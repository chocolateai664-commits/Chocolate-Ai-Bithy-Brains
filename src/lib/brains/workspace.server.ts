import type { Db } from "./db.server";

export type WorkspaceRole = "owner" | "admin" | "member";

export interface WorkspaceSummary {
  id: string;
  name: string;
  slug: string;
  plan: string;
  role: WorkspaceRole;
  createdAt: string;
}

export interface WorkspaceListResult {
  schemaReady: boolean;
  workspaces: WorkspaceSummary[];
  error?: string;
}

/** True when PostgREST / Postgres reports a missing table, view, column, or RPC. */
export function isMissingSchemaError(
  error: { code?: string | null; message?: string | null } | null | undefined,
): boolean {
  if (!error) return false;
  const code = error.code ?? "";
  const msg = (error.message ?? "").toLowerCase();
  return (
    code === "42P01" ||
    code === "42703" ||
    code === "PGRST205" ||
    code === "PGRST204" ||
    code === "PGRST202" ||
    msg.includes("does not exist") ||
    msg.includes("could not find the table") ||
    msg.includes("could not find the function") ||
    msg.includes("schema cache")
  );
}

export function slugifyWorkspaceName(name: string): string {
  const cleaned = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
  return cleaned.length >= 3 ? cleaned : "workspace";
}

function defaultWorkspaceName(email?: string | null, displayName?: string | null): string {
  const raw = displayName?.trim() || email?.split("@")[0]?.trim() || "Personal";
  return `${raw}'s Workspace`.slice(0, 120);
}

/** Lists every organization the authenticated user belongs to under RLS. */
export async function listUserWorkspaces(db: Db, userId: string): Promise<WorkspaceListResult> {
  const { data, error } = await db
    .from("organization_members")
    .select("role, created_at, organizations ( id, name, slug, plan, created_at )")
    .eq("user_id", userId)
    .order("created_at", { ascending: true });

  if (error) {
    if (isMissingSchemaError(error)) {
      console.error("[Workspace] Multi-tenant schema not initialized:", {
        code: error.code,
        message: error.message,
        hint: "Run supabase/migrations/20261219143000_multi_tenant_workspaces.sql in Supabase SQL Editor.",
      });
      return {
        schemaReady: false,
        workspaces: [],
        error: `${error.code ?? "SCHEMA_MISSING"}: ${error.message}`,
      };
    }
    console.error("[Workspace] Failed to list organization memberships:", {
      code: error.code,
      message: error.message,
    });
    return {
      schemaReady: true,
      workspaces: [],
      error: `${error.code ?? "QUERY_ERROR"}: ${error.message}`,
    };
  }

  const workspaces: WorkspaceSummary[] = [];
  for (const row of data ?? []) {
    const orgRaw = row.organizations as unknown;
    const org = (Array.isArray(orgRaw) ? orgRaw[0] : orgRaw) as {
      id: string;
      name: string;
      slug: string;
      plan: string;
      created_at: string;
    } | null;
    if (!org) continue;
    workspaces.push({
      id: org.id,
      name: org.name,
      slug: org.slug,
      plan: org.plan,
      role: (row.role as WorkspaceRole) ?? "member",
      createdAt: org.created_at,
    });
  }

  return { schemaReady: true, workspaces };
}

/**
 * Atomically creates an organization and assigns the authenticated caller as owner.
 * Uses the `create_workspace` SECURITY DEFINER RPC first, falling back to
 * `supabaseAdmin` only when server credentials are available.
 */
export async function createUserWorkspace(
  db: Db,
  userId: string,
  name: string,
  slug?: string,
): Promise<WorkspaceSummary> {
  const trimmed = name.trim();
  if (!trimmed || trimmed.length > 120) {
    throw new Error("Workspace name must be between 1 and 120 characters.");
  }

  const { data, error } = await db.rpc("create_workspace", {
    _name: trimmed,
    _slug: slug?.trim() || null,
  });

  if (!error && data) {
    const row = Array.isArray(data) ? data[0] : data;
    if (row) {
      return {
        id: row.id,
        name: row.name,
        slug: row.slug,
        plan: row.plan,
        role: (row.role as WorkspaceRole) ?? "owner",
        createdAt: row.created_at,
      };
    }
  }

  if (error) {
    console.error("[Workspace] create_workspace RPC failed:", {
      code: error.code,
      message: error.message,
    });
    if (isMissingSchemaError(error)) {
      throw new Error(
        "Workspace tables are not initialized yet. Run supabase/migrations/20261219143000_multi_tenant_workspaces.sql in Supabase SQL Editor.",
      );
    }
  }

  // Fallback for trusted server environments when RPC wasn't reachable.
  const hasServiceRole =
    Boolean(process.env["SUPABASE_URL"]) && Boolean(process.env["SUPABASE_SERVICE_ROLE_KEY"]);
  if (!hasServiceRole) {
    throw new Error(error?.message ?? "Could not create workspace.");
  }

  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const baseSlug = slugifyWorkspaceName(slug?.trim() || trimmed);
  const uniqueSlug = `${baseSlug}-${crypto.randomUUID().slice(0, 6)}`;

  const { data: org, error: orgError } = await supabaseAdmin
    .from("organizations")
    .insert({ name: trimmed, slug: uniqueSlug, plan: "free" })
    .select("id, name, slug, plan, created_at")
    .single();

  if (orgError || !org) {
    console.error("[Workspace] Failed to insert organization:", {
      code: orgError?.code,
      message: orgError?.message,
    });
    throw new Error(orgError?.message ?? "Could not create workspace.");
  }

  const { error: memberError } = await supabaseAdmin
    .from("organization_members")
    .insert({ org_id: org.id, user_id: userId, role: "owner" });

  if (memberError) {
    console.error("[Workspace] Failed to insert owner membership:", {
      code: memberError.code,
      message: memberError.message,
    });
    throw new Error(memberError.message);
  }

  return {
    id: org.id,
    name: org.name,
    slug: org.slug,
    plan: org.plan,
    role: "owner",
    createdAt: org.created_at,
  };
}

/**
 * Ensures the authenticated user belongs to at least one workspace.
 * Automatically provisions a personal workspace for newly registered users
 * when the multi-tenant schema is ready.
 */
export async function ensureUserWorkspace(
  db: Db,
  userId: string,
  options: { email?: string | null; displayName?: string | null } = {},
): Promise<{
  schemaReady: boolean;
  workspace: WorkspaceSummary | null;
  workspaces: WorkspaceSummary[];
  autoCreated: boolean;
  error?: string;
}> {
  const existing = await listUserWorkspaces(db, userId);
  if (!existing.schemaReady) {
    return {
      schemaReady: false,
      workspace: null,
      workspaces: [],
      autoCreated: false,
      ...(existing.error ? { error: existing.error } : {}),
    };
  }

  if (existing.workspaces.length > 0) {
    return {
      schemaReady: true,
      workspace: existing.workspaces[0]!,
      workspaces: existing.workspaces,
      autoCreated: false,
    };
  }

  // Only attempt auto-provisioning if we didn't hit a transient query error.
  if (existing.error) {
    return {
      schemaReady: true,
      workspace: null,
      workspaces: [],
      autoCreated: false,
      error: existing.error,
    };
  }

  try {
    const created = await createUserWorkspace(
      db,
      userId,
      defaultWorkspaceName(options.email, options.displayName),
    );
    return {
      schemaReady: true,
      workspace: created,
      workspaces: [created],
      autoCreated: true,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Could not auto-provision workspace";
    console.error("[Workspace] Auto-provisioning failed:", { userId, message: msg });
    return {
      schemaReady: true,
      workspace: null,
      workspaces: [],
      autoCreated: false,
      error: msg,
    };
  }
}
