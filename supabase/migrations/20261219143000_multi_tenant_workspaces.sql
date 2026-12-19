-- ============================================================================
-- Multi-Tenant Workspaces & Row Level Security (RLS) Migration
-- ============================================================================
-- Adds:
--   1. public.organizations (id, name, slug, plan, created_at, updated_at)
--   2. public.organization_members (id, org_id, user_id, role, created_at)
--   3. public.api_keys (org-scoped hashed API keys — never stores raw secrets)
--   4. org_id foreign key & index on core tenant-scoped tables:
--        conversations, memories, documents, document_chunks, audit_logs,
--        ai_requests, tool_executions
--   5. public.knowledge_chunks (security-invoker view over document_chunks so
--      the RAG pipeline keeps one source of truth with full RLS inheritance)
--   6. Strict RLS policies isolating every tenant-scoped table by org membership
--   7. Atomic create_workspace() RPC & updated handle_new_user() trigger so
--      every new Supabase Auth user automatically gets a personal workspace
--   8. Idempotent backfill for existing users and rows
--
-- Safe to run repeatedly in the Supabase SQL Editor.
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Organizations -----------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.organizations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL CHECK (char_length(trim(name)) BETWEEN 1 AND 120),
  slug text NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9][a-z0-9-]{1,62}[a-z0-9]$'),
  plan text NOT NULL DEFAULT 'free' CHECK (plan IN ('free', 'pro', 'enterprise')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.organizations TO authenticated;
GRANT ALL ON public.organizations TO service_role;
REVOKE ALL ON public.organizations FROM anon;
ALTER TABLE public.organizations ENABLE ROW LEVEL SECURITY;

DROP TRIGGER IF EXISTS organizations_updated ON public.organizations;
CREATE TRIGGER organizations_updated
  BEFORE UPDATE ON public.organizations
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 2. Organization Members ----------------------------------------------------
CREATE TABLE IF NOT EXISTS public.organization_members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role text NOT NULL DEFAULT 'member' CHECK (role IN ('owner', 'admin', 'member')),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (org_id, user_id)
);

CREATE INDEX IF NOT EXISTS organization_members_user_idx
  ON public.organization_members (user_id, org_id);
CREATE INDEX IF NOT EXISTS organization_members_org_idx
  ON public.organization_members (org_id, role);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.organization_members TO authenticated;
GRANT ALL ON public.organization_members TO service_role;
REVOKE ALL ON public.organization_members FROM anon;
ALTER TABLE public.organization_members ENABLE ROW LEVEL SECURITY;

-- 3. Membership Helper Functions (scoped strictly to auth.uid()) -------------
-- Avoids recursive RLS evaluation while preventing callers from probing
-- another user's organization memberships.
CREATE OR REPLACE FUNCTION public.is_org_member(_org_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.organization_members om
    WHERE om.org_id = _org_id
      AND om.user_id = auth.uid()
  );
$$;

CREATE OR REPLACE FUNCTION public.has_org_role(_org_id uuid, _roles text[])
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.organization_members om
    WHERE om.org_id = _org_id
      AND om.user_id = auth.uid()
      AND om.role = ANY(_roles)
  );
$$;

REVOKE ALL ON FUNCTION public.is_org_member(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_org_member(uuid) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.has_org_role(uuid, text[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.has_org_role(uuid, text[]) TO authenticated, service_role;

-- 4. RLS Policies for Organizations & Members --------------------------------
DROP POLICY IF EXISTS "members read organizations" ON public.organizations;
CREATE POLICY "members read organizations"
  ON public.organizations FOR SELECT TO authenticated
  USING (public.is_org_member(id));

DROP POLICY IF EXISTS "admins update organizations" ON public.organizations;
CREATE POLICY "admins update organizations"
  ON public.organizations FOR UPDATE TO authenticated
  USING (public.has_org_role(id, ARRAY['owner', 'admin']))
  WITH CHECK (public.has_org_role(id, ARRAY['owner', 'admin']));

DROP POLICY IF EXISTS "owners delete organizations" ON public.organizations;
CREATE POLICY "owners delete organizations"
  ON public.organizations FOR DELETE TO authenticated
  USING (public.has_org_role(id, ARRAY['owner']));

-- Direct inserts are disabled for clients; use create_workspace() RPC so
-- organization + owner membership are created atomically.
DROP POLICY IF EXISTS "create organizations via rpc only" ON public.organizations;
CREATE POLICY "create organizations via rpc only"
  ON public.organizations AS RESTRICTIVE FOR INSERT TO authenticated, anon
  WITH CHECK (false);

DROP POLICY IF EXISTS "members read org memberships" ON public.organization_members;
CREATE POLICY "members read org memberships"
  ON public.organization_members FOR SELECT TO authenticated
  USING (public.is_org_member(org_id));

DROP POLICY IF EXISTS "admins add org members" ON public.organization_members;
CREATE POLICY "admins add org members"
  ON public.organization_members FOR INSERT TO authenticated
  WITH CHECK (
    public.has_org_role(org_id, ARRAY['owner', 'admin'])
    AND role <> 'owner'
  );

DROP POLICY IF EXISTS "admins update org members" ON public.organization_members;
CREATE POLICY "admins update org members"
  ON public.organization_members FOR UPDATE TO authenticated
  USING (public.has_org_role(org_id, ARRAY['owner', 'admin']))
  WITH CHECK (
    public.has_org_role(org_id, ARRAY['owner', 'admin'])
    AND (role <> 'owner' OR public.has_org_role(org_id, ARRAY['owner']))
  );

DROP POLICY IF EXISTS "admins remove org members or self leave" ON public.organization_members;
CREATE POLICY "admins remove org members or self leave"
  ON public.organization_members FOR DELETE TO authenticated
  USING (
    public.has_org_role(org_id, ARRAY['owner', 'admin'])
    OR (user_id = auth.uid() AND role <> 'owner')
  );

-- 5. API Keys (org-scoped, hashed secrets only) ------------------------------
CREATE TABLE IF NOT EXISTS public.api_keys (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (char_length(trim(name)) BETWEEN 1 AND 120),
  key_prefix text NOT NULL,
  key_hash text NOT NULL UNIQUE,
  scopes text[] NOT NULL DEFAULT ARRAY['chat:invoke'],
  last_used_at timestamptz,
  revoked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS api_keys_org_idx
  ON public.api_keys (org_id, created_at DESC);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.api_keys TO authenticated;
GRANT ALL ON public.api_keys TO service_role;
REVOKE ALL ON public.api_keys FROM anon;
ALTER TABLE public.api_keys ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "members read org api keys" ON public.api_keys;
CREATE POLICY "members read org api keys"
  ON public.api_keys FOR SELECT TO authenticated
  USING (public.is_org_member(org_id));

DROP POLICY IF EXISTS "admins manage org api keys" ON public.api_keys;
CREATE POLICY "admins manage org api keys"
  ON public.api_keys FOR INSERT TO authenticated
  WITH CHECK (
    user_id = auth.uid()
    AND public.has_org_role(org_id, ARRAY['owner', 'admin'])
  );

DROP POLICY IF EXISTS "admins update org api keys" ON public.api_keys;
CREATE POLICY "admins update org api keys"
  ON public.api_keys FOR UPDATE TO authenticated
  USING (public.has_org_role(org_id, ARRAY['owner', 'admin']))
  WITH CHECK (public.has_org_role(org_id, ARRAY['owner', 'admin']));

DROP POLICY IF EXISTS "admins delete org api keys" ON public.api_keys;
CREATE POLICY "admins delete org api keys"
  ON public.api_keys FOR DELETE TO authenticated
  USING (public.has_org_role(org_id, ARRAY['owner', 'admin']));

-- 6. Scope Core Tables with org_id -------------------------------------------
ALTER TABLE public.conversations
  ADD COLUMN IF NOT EXISTS org_id uuid REFERENCES public.organizations(id) ON DELETE CASCADE;
CREATE INDEX IF NOT EXISTS conversations_org_idx
  ON public.conversations (org_id, updated_at DESC);

ALTER TABLE public.memories
  ADD COLUMN IF NOT EXISTS org_id uuid REFERENCES public.organizations(id) ON DELETE CASCADE;
CREATE INDEX IF NOT EXISTS memories_org_idx
  ON public.memories (org_id, created_at DESC);

ALTER TABLE public.documents
  ADD COLUMN IF NOT EXISTS org_id uuid REFERENCES public.organizations(id) ON DELETE CASCADE;
CREATE INDEX IF NOT EXISTS documents_org_idx
  ON public.documents (org_id, created_at DESC);

ALTER TABLE public.document_chunks
  ADD COLUMN IF NOT EXISTS org_id uuid REFERENCES public.organizations(id) ON DELETE CASCADE;
CREATE INDEX IF NOT EXISTS document_chunks_org_idx
  ON public.document_chunks (org_id, document_id, chunk_index);

ALTER TABLE public.audit_logs
  ADD COLUMN IF NOT EXISTS org_id uuid REFERENCES public.organizations(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS audit_logs_org_idx
  ON public.audit_logs (org_id, created_at DESC);

ALTER TABLE public.ai_requests
  ADD COLUMN IF NOT EXISTS org_id uuid REFERENCES public.organizations(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS ai_requests_org_idx
  ON public.ai_requests (org_id, created_at DESC);

ALTER TABLE public.tool_executions
  ADD COLUMN IF NOT EXISTS org_id uuid REFERENCES public.organizations(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS tool_executions_org_idx
  ON public.tool_executions (org_id, created_at DESC);

-- Expose knowledge_chunks as a security-invoker view over document_chunks so
-- RAG keeps one canonical table while inheriting document_chunks RLS policies.
CREATE OR REPLACE VIEW public.knowledge_chunks
  WITH (security_invoker = true) AS
SELECT
  id,
  org_id,
  document_id,
  user_id,
  chunk_index,
  content,
  application,
  page_number,
  section,
  embedding,
  created_at
FROM public.document_chunks;

GRANT SELECT ON public.knowledge_chunks TO authenticated;
GRANT ALL ON public.knowledge_chunks TO service_role;
REVOKE ALL ON public.knowledge_chunks FROM anon;

-- 7. Tenant-Scoped RLS Policies on Core Tables -------------------------------
-- Conversations
ALTER TABLE public.conversations ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "own conversations" ON public.conversations;
DROP POLICY IF EXISTS "org members access conversations" ON public.conversations;
CREATE POLICY "org members access conversations"
  ON public.conversations FOR ALL TO authenticated
  USING (
    (org_id IS NOT NULL AND public.is_org_member(org_id))
    OR (org_id IS NULL AND auth.uid() = user_id)
  )
  WITH CHECK (
    (org_id IS NOT NULL AND public.is_org_member(org_id) AND auth.uid() = user_id)
    OR (org_id IS NULL AND auth.uid() = user_id)
  );

-- Memories
ALTER TABLE public.memories ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "own memories" ON public.memories;
DROP POLICY IF EXISTS "org members access memories" ON public.memories;
CREATE POLICY "org members access memories"
  ON public.memories FOR ALL TO authenticated
  USING (
    (org_id IS NOT NULL AND public.is_org_member(org_id))
    OR (org_id IS NULL AND auth.uid() = user_id)
  )
  WITH CHECK (
    (org_id IS NOT NULL AND public.is_org_member(org_id) AND auth.uid() = user_id)
    OR (org_id IS NULL AND auth.uid() = user_id)
  );

-- Documents
ALTER TABLE public.documents ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "own documents" ON public.documents;
DROP POLICY IF EXISTS "org members access documents" ON public.documents;
CREATE POLICY "org members access documents"
  ON public.documents FOR ALL TO authenticated
  USING (
    (org_id IS NOT NULL AND public.is_org_member(org_id))
    OR (org_id IS NULL AND auth.uid() = user_id)
  )
  WITH CHECK (
    (org_id IS NOT NULL AND public.is_org_member(org_id) AND auth.uid() = user_id)
    OR (org_id IS NULL AND auth.uid() = user_id)
  );

-- Document Chunks (backing store for knowledge_chunks)
ALTER TABLE public.document_chunks ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "own chunks" ON public.document_chunks;
DROP POLICY IF EXISTS "org members access document chunks" ON public.document_chunks;
CREATE POLICY "org members access document chunks"
  ON public.document_chunks FOR ALL TO authenticated
  USING (
    (org_id IS NOT NULL AND public.is_org_member(org_id))
    OR (org_id IS NULL AND auth.uid() = user_id)
  )
  WITH CHECK (
    (org_id IS NOT NULL AND public.is_org_member(org_id) AND auth.uid() = user_id)
    OR (org_id IS NULL AND auth.uid() = user_id)
  );

-- AI Requests
ALTER TABLE public.ai_requests ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "own ai requests" ON public.ai_requests;
DROP POLICY IF EXISTS "org members read ai requests" ON public.ai_requests;
CREATE POLICY "org members read ai requests"
  ON public.ai_requests FOR SELECT TO authenticated
  USING (
    (org_id IS NOT NULL AND public.is_org_member(org_id))
    OR auth.uid() = user_id
    OR EXISTS (
      SELECT 1 FROM public.user_roles ur
      WHERE ur.user_id = auth.uid() AND ur.role = 'admin'
    )
  );

DROP POLICY IF EXISTS "insert own ai requests" ON public.ai_requests;
CREATE POLICY "insert own ai requests"
  ON public.ai_requests FOR INSERT TO authenticated
  WITH CHECK (
    auth.uid() = user_id
    AND (org_id IS NULL OR public.is_org_member(org_id))
  );

-- Tool Executions
ALTER TABLE public.tool_executions ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "own tool executions" ON public.tool_executions;
DROP POLICY IF EXISTS "org members read tool executions" ON public.tool_executions;
CREATE POLICY "org members read tool executions"
  ON public.tool_executions FOR SELECT TO authenticated
  USING (
    (org_id IS NOT NULL AND public.is_org_member(org_id))
    OR auth.uid() = user_id
    OR EXISTS (
      SELECT 1 FROM public.user_roles ur
      WHERE ur.user_id = auth.uid() AND ur.role = 'admin'
    )
  );

DROP POLICY IF EXISTS "insert own tool executions" ON public.tool_executions;
CREATE POLICY "insert own tool executions"
  ON public.tool_executions FOR INSERT TO authenticated
  WITH CHECK (
    auth.uid() = user_id
    AND (org_id IS NULL OR public.is_org_member(org_id))
  );

-- Audit Logs (append-only via service_role; readable by org members / global admins)
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
REVOKE INSERT, UPDATE, DELETE ON public.audit_logs FROM anon, authenticated;

DROP POLICY IF EXISTS "admins read audit" ON public.audit_logs;
DROP POLICY IF EXISTS "org members read audit logs" ON public.audit_logs;
CREATE POLICY "org members read audit logs"
  ON public.audit_logs FOR SELECT TO authenticated
  USING (
    (org_id IS NOT NULL AND public.is_org_member(org_id))
    OR EXISTS (
      SELECT 1 FROM public.user_roles ur
      WHERE ur.user_id = auth.uid() AND ur.role = 'admin'
    )
  );

DROP POLICY IF EXISTS "audit logs are system written (no insert)" ON public.audit_logs;
CREATE POLICY "audit logs are system written (no insert)"
  ON public.audit_logs AS RESTRICTIVE FOR INSERT TO authenticated, anon
  WITH CHECK (false);

DROP POLICY IF EXISTS "audit logs are immutable (no update)" ON public.audit_logs;
CREATE POLICY "audit logs are immutable (no update)"
  ON public.audit_logs AS RESTRICTIVE FOR UPDATE TO authenticated, anon
  USING (false);

DROP POLICY IF EXISTS "audit logs are immutable (no delete)" ON public.audit_logs;
CREATE POLICY "audit logs are immutable (no delete)"
  ON public.audit_logs AS RESTRICTIVE FOR DELETE TO authenticated, anon
  USING (false);

-- 8. Atomic Workspace Creation RPC -------------------------------------------
CREATE OR REPLACE FUNCTION public.create_workspace(_name text, _slug text DEFAULT NULL)
RETURNS TABLE (
  id uuid,
  name text,
  slug text,
  plan text,
  role text,
  created_at timestamptz
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_name text := trim(coalesce(_name, ''));
  v_base_slug text;
  v_slug text;
  v_org public.organizations;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Unauthorized' USING ERRCODE = '42501';
  END IF;

  IF char_length(v_name) < 1 OR char_length(v_name) > 120 THEN
    RAISE EXCEPTION 'Workspace name must be between 1 and 120 characters' USING ERRCODE = '22023';
  END IF;

  v_base_slug := lower(regexp_replace(coalesce(nullif(trim(_slug), ''), v_name), '[^a-zA-Z0-9]+', '-', 'g'));
  v_base_slug := trim(both '-' from v_base_slug);
  IF char_length(v_base_slug) < 3 THEN
    v_base_slug := 'workspace';
  END IF;
  v_base_slug := left(v_base_slug, 48);
  v_slug := v_base_slug || '-' || substr(encode(gen_random_bytes(4), 'hex'), 1, 6);

  INSERT INTO public.organizations (name, slug, plan)
  VALUES (v_name, v_slug, 'free')
  RETURNING * INTO v_org;

  INSERT INTO public.organization_members (org_id, user_id, role)
  VALUES (v_org.id, v_user_id, 'owner');

  RETURN QUERY
  SELECT v_org.id, v_org.name, v_org.slug, v_org.plan, 'owner'::text, v_org.created_at;
END;
$$;

REVOKE ALL ON FUNCTION public.create_workspace(text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_workspace(text, text) TO authenticated, service_role;

-- 9. Auto-Provision Personal Workspace on Sign-Up ----------------------------
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_display text := coalesce(nullif(trim(NEW.raw_user_meta_data->>'display_name'), ''), split_part(NEW.email, '@', 1), 'Personal');
  v_base_slug text;
  v_slug text;
  v_org_id uuid;
BEGIN
  INSERT INTO public.profiles (id, display_name)
  VALUES (NEW.id, coalesce(NEW.raw_user_meta_data->>'display_name', NEW.email))
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.user_roles (user_id, role)
  VALUES (NEW.id, 'user')
  ON CONFLICT (user_id, role) DO NOTHING;

  IF NOT EXISTS (SELECT 1 FROM public.organization_members om WHERE om.user_id = NEW.id) THEN
    v_base_slug := lower(regexp_replace(v_display, '[^a-zA-Z0-9]+', '-', 'g'));
    v_base_slug := trim(both '-' from v_base_slug);
    IF char_length(v_base_slug) < 3 THEN
      v_base_slug := 'workspace';
    END IF;
    v_base_slug := left(v_base_slug, 40);
    v_slug := v_base_slug || '-' || substr(replace(NEW.id::text, '-', ''), 1, 8);

    INSERT INTO public.organizations (name, slug, plan)
    VALUES (left(v_display || '''s Workspace', 120), v_slug, 'free')
    RETURNING id INTO v_org_id;

    INSERT INTO public.organization_members (org_id, user_id, role)
    VALUES (v_org_id, NEW.id, 'owner')
    ON CONFLICT (org_id, user_id) DO NOTHING;
  END IF;

  RETURN NEW;
END;
$$;

-- 10. Backfill Existing Users & Rows -----------------------------------------
DO $$
DECLARE
  r record;
  v_org_id uuid;
  v_display text;
  v_base_slug text;
  v_slug text;
BEGIN
  FOR r IN
    SELECT u.id, u.email, u.raw_user_meta_data
    FROM auth.users u
    WHERE NOT EXISTS (
      SELECT 1 FROM public.organization_members om WHERE om.user_id = u.id
    )
  LOOP
    v_display := coalesce(nullif(trim(r.raw_user_meta_data->>'display_name'), ''), split_part(r.email, '@', 1), 'Personal');
    v_base_slug := lower(regexp_replace(v_display, '[^a-zA-Z0-9]+', '-', 'g'));
    v_base_slug := trim(both '-' from v_base_slug);
    IF char_length(v_base_slug) < 3 THEN
      v_base_slug := 'workspace';
    END IF;
    v_base_slug := left(v_base_slug, 40);
    v_slug := v_base_slug || '-' || substr(replace(r.id::text, '-', ''), 1, 8);

    INSERT INTO public.organizations (name, slug, plan)
    VALUES (left(v_display || '''s Workspace', 120), v_slug, 'free')
    ON CONFLICT (slug) DO NOTHING
    RETURNING id INTO v_org_id;

    IF v_org_id IS NULL THEN
      SELECT id INTO v_org_id FROM public.organizations WHERE slug = v_slug LIMIT 1;
    END IF;

    IF v_org_id IS NOT NULL THEN
      INSERT INTO public.organization_members (org_id, user_id, role)
      VALUES (v_org_id, r.id, 'owner')
      ON CONFLICT (org_id, user_id) DO NOTHING;
    END IF;
  END LOOP;

  -- Backfill org_id on existing rows where NULL using each user's earliest workspace
  UPDATE public.conversations c
  SET org_id = om.org_id
  FROM (
    SELECT DISTINCT ON (user_id) user_id, org_id
    FROM public.organization_members
    ORDER BY user_id, created_at ASC
  ) om
  WHERE c.org_id IS NULL AND c.user_id = om.user_id;

  UPDATE public.memories m
  SET org_id = om.org_id
  FROM (
    SELECT DISTINCT ON (user_id) user_id, org_id
    FROM public.organization_members
    ORDER BY user_id, created_at ASC
  ) om
  WHERE m.org_id IS NULL AND m.user_id = om.user_id;

  UPDATE public.documents d
  SET org_id = om.org_id
  FROM (
    SELECT DISTINCT ON (user_id) user_id, org_id
    FROM public.organization_members
    ORDER BY user_id, created_at ASC
  ) om
  WHERE d.org_id IS NULL AND d.user_id = om.user_id;

  UPDATE public.document_chunks dc
  SET org_id = d.org_id
  FROM public.documents d
  WHERE dc.org_id IS NULL AND dc.document_id = d.id AND d.org_id IS NOT NULL;

  UPDATE public.audit_logs al
  SET org_id = om.org_id
  FROM (
    SELECT DISTINCT ON (user_id) user_id, org_id
    FROM public.organization_members
    ORDER BY user_id, created_at ASC
  ) om
  WHERE al.org_id IS NULL AND al.user_id = om.user_id;

  UPDATE public.ai_requests ar
  SET org_id = om.org_id
  FROM (
    SELECT DISTINCT ON (user_id) user_id, org_id
    FROM public.organization_members
    ORDER BY user_id, created_at ASC
  ) om
  WHERE ar.org_id IS NULL AND ar.user_id = om.user_id;

  UPDATE public.tool_executions te
  SET org_id = om.org_id
  FROM (
    SELECT DISTINCT ON (user_id) user_id, org_id
    FROM public.organization_members
    ORDER BY user_id, created_at ASC
  ) om
  WHERE te.org_id IS NULL AND te.user_id = om.user_id;
END $$;
