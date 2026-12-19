import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { toCsv } from "@/lib/brains/csv";
import { redactApplications } from "@/lib/brains/redact";
import { z } from "zod";

/** Typed RPC surface used by the Bithy Brains control center UI. */

export const listWorkspaces = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { listUserWorkspaces } = await import("@/lib/brains/workspace.server");
    return listUserWorkspaces(context.supabase, context.userId);
  });

export const ensureWorkspace = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        displayName: z.string().trim().max(120).optional(),
      })
      .parse(input ?? {}),
  )
  .handler(async ({ data, context }) => {
    const { ensureUserWorkspace } = await import("@/lib/brains/workspace.server");
    const claimEmail =
      typeof context.claims?.["email"] === "string" ? context.claims["email"] : null;
    return ensureUserWorkspace(context.supabase, context.userId, {
      email: claimEmail,
      displayName: data.displayName ?? null,
    });
  });

export const createWorkspace = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        name: z.string().trim().min(1, "Workspace name is required").max(120),
        slug: z.string().trim().max(64).optional(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { createUserWorkspace } = await import("@/lib/brains/workspace.server");
    return createUserWorkspace(context.supabase, context.userId, data.name, data.slug);
  });

export const getBrainOverview = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        orgId: z.string().uuid().optional(),
      })
      .parse(input ?? {}),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId, claims } = context;
    const { ensureUserWorkspace, isMissingSchemaError } =
      await import("@/lib/brains/workspace.server");
    const since = new Date(Date.now() - 7 * 24 * 3600 * 1000).toISOString();

    const envConfigured =
      Boolean(process.env["SUPABASE_URL"]) && Boolean(process.env["SUPABASE_PUBLISHABLE_KEY"]);
    if (!envConfigured) {
      console.error("[Telemetry] Supabase environment variables missing:", {
        hasUrl: Boolean(process.env["SUPABASE_URL"]),
        hasPublishableKey: Boolean(process.env["SUPABASE_PUBLISHABLE_KEY"]),
        hasServiceRoleKey: Boolean(process.env["SUPABASE_SERVICE_ROLE_KEY"]),
      });
    }

    const claimEmail = typeof claims?.["email"] === "string" ? claims["email"] : null;
    const claimMeta = claims?.["user_metadata"] as { display_name?: string } | undefined;
    const workspaceResult = await ensureUserWorkspace(supabase, userId, {
      email: claimEmail,
      displayName: claimMeta?.display_name ?? null,
    });

    const workspaces = workspaceResult.workspaces;
    let activeWorkspace = workspaceResult.workspace;
    if (data.orgId) {
      const matched = workspaces.find((w) => w.id === data.orgId);
      if (!matched && workspaceResult.schemaReady && workspaces.length > 0) {
        const err = new Error("Forbidden: You are not a member of this workspace.") as Error & {
          status: number;
          statusCode: number;
        };
        err.status = 403;
        err.statusCode = 403;
        throw err;
      }
      if (matched) activeWorkspace = matched;
    }

    const orgScopeId = workspaceResult.schemaReady && activeWorkspace ? activeWorkspace.id : null;

    const scopeCount = (
      table: "memories" | "documents" | "document_chunks" | "conversations",
      orgId: string | null,
    ) => {
      const base = supabase.from(table).select("id", { count: "exact", head: true });
      return orgId ? base.eq("org_id", orgId) : base;
    };

    const scopeRequests = (orgId: string | null) => {
      const base = supabase
        .from("ai_requests")
        .select(
          "latency_ms, memory_ms, rag_ms, prompt_tokens, completion_tokens, estimated_cost, success, intent, model_id, created_at",
        )
        .gte("created_at", since)
        .order("created_at", { ascending: false })
        .limit(500);
      return orgId ? base.eq("org_id", orgId) : base;
    };

    const scopeExecutions = (orgId: string | null) => {
      const base = supabase
        .from("tool_executions")
        .select("tool_slug, success, duration_ms")
        .gte("created_at", since)
        .limit(500);
      return orgId ? base.eq("org_id", orgId) : base;
    };

    const [
      memories,
      documents,
      chunks,
      conversations,
      requests,
      executions,
      apps,
      tools,
      models,
      admin,
    ] = await Promise.all([
      scopeCount("memories", orgScopeId),
      scopeCount("documents", orgScopeId),
      scopeCount("document_chunks", orgScopeId),
      scopeCount("conversations", orgScopeId),
      scopeRequests(orgScopeId),
      scopeExecutions(orgScopeId),
      supabase.from("applications").select("*").order("name"),
      supabase.from("tools").select("*").order("name"),
      supabase.from("ai_models").select("*").order("priority"),
      supabase
        .from("user_roles")
        .select("role")
        .eq("user_id", userId)
        .eq("role", "admin")
        .maybeSingle(),
    ]);

    const missingTables: string[] = [];
    const warnings: string[] = [];

    if (!workspaceResult.schemaReady) {
      missingTables.push("organizations", "organization_members");
      if (workspaceResult.error) {
        warnings.push(`Multi-tenant workspace schema not applied (${workspaceResult.error}).`);
      }
    }

    const queryChecks = [
      { table: "memories", error: memories.error },
      { table: "documents", error: documents.error },
      { table: "document_chunks", error: chunks.error },
      { table: "conversations", error: conversations.error },
      { table: "ai_requests", error: requests.error },
      { table: "tool_executions", error: executions.error },
      { table: "applications", error: apps.error },
      { table: "tools", error: tools.error },
      { table: "ai_models", error: models.error },
      { table: "user_roles", error: admin.error },
    ];

    for (const check of queryChecks) {
      if (!check.error) continue;
      console.error(`[Telemetry] Query failed for table "${check.table}":`, {
        code: check.error.code,
        message: check.error.message,
        hint: check.error.hint,
        details: check.error.details,
        orgId: orgScopeId,
      });
      if (isMissingSchemaError(check.error)) {
        missingTables.push(check.table);
      }
      warnings.push(`${check.table}: ${check.error.code ?? "ERROR"} — ${check.error.message}`);
    }

    const uniqueMissing = Array.from(new Set(missingTables));
    const reqRows = requests.data ?? [];
    const successful = reqRows.filter((r) => r.success).length;
    const avg = (nums: number[]) =>
      nums.length ? Math.round(nums.reduce((a, b) => a + b, 0) / nums.length) : 0;

    const toolStats = new Map<string, { runs: number; failures: number; avgMs: number[] }>();
    for (const row of executions.data ?? []) {
      const entry = toolStats.get(row.tool_slug) ?? { runs: 0, failures: 0, avgMs: [] };
      entry.runs += 1;
      if (!row.success) entry.failures += 1;
      entry.avgMs.push(row.duration_ms);
      toolStats.set(row.tool_slug, entry);
    }

    return {
      isAdmin: !!admin.data,
      workspaces,
      activeWorkspace,
      diagnostics: {
        envConfigured,
        schemaReady: uniqueMissing.length === 0,
        orgSchemaReady: workspaceResult.schemaReady,
        workspaceError: workspaceResult.error ?? null,
        missingTables: uniqueMissing,
        warnings,
      },
      health: {
        api: "operational" as const,
        database:
          memories.error || conversations.error ? ("degraded" as const) : ("operational" as const),
        vectorSearch: chunks.error ? ("degraded" as const) : ("operational" as const),
        aiProviders:
          reqRows.length === 0
            ? ("idle" as const)
            : successful > 0
              ? ("operational" as const)
              : ("degraded" as const),
      },
      usage: {
        requests: reqRows.length,
        successful,
        failed: reqRows.length - successful,
        tokens: reqRows.reduce((a, r) => a + r.prompt_tokens + r.completion_tokens, 0),
        cost: Number(reqRows.reduce((a, r) => a + Number(r.estimated_cost), 0).toFixed(4)),
        avgLatencyMs: avg(reqRows.map((r) => r.latency_ms)),
        avgMemoryMs: avg(reqRows.map((r) => r.memory_ms)),
        avgRagMs: avg(reqRows.map((r) => r.rag_ms)),
      },
      knowledge: {
        memories: memories.count ?? 0,
        documents: documents.count ?? 0,
        embeddings: (chunks.count ?? 0) + (memories.count ?? 0),
        conversations: conversations.count ?? 0,
      },
      // Connector endpoints are admin-only operational configuration.
      applications: redactApplications(apps.data ?? [], !!admin.data),

      tools: (tools.data ?? []).map((t) => {
        const stat = toolStats.get(t.slug);
        return {
          ...t,
          runs: stat?.runs ?? 0,
          failures: stat?.failures ?? 0,
          avgMs: avg(stat?.avgMs ?? []),
        };
      }),
      models: models.data ?? [],
      recentRequests: reqRows.slice(0, 15),
    };
  });

export const listMemories = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase
      .from("memories")
      .select("id, content, memory_type, importance, confidence, source, application, created_at")
      .order("created_at", { ascending: false })
      .limit(100);
    if (error) throw new Error(error.message);
    return data;
  });

export const deleteMemory = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase.from("memories").delete().eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const listAuditEvents = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        search: z.string().trim().max(120).optional(),
        requestId: z.string().uuid().optional(),
        from: z.string().datetime().optional(),
        to: z.string().datetime().optional(),
        limit: z.number().int().min(10).max(200).default(100),
      })
      .parse(input ?? {}),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;

    // RLS decides visibility: admins see every row, everyone else only their own.
    const withFilters = <
      T extends {
        gte: (c: string, v: string) => T;
        lte: (c: string, v: string) => T;
        eq: (c: string, v: string) => T;
      },
    >(
      q: T,
    ): T => {
      let out = q;
      if (data.from) out = out.gte("created_at", data.from);
      if (data.to) out = out.lte("created_at", data.to);
      if (data.requestId) out = out.eq("request_id", data.requestId);
      return out;
    };

    let auditQuery = withFilters(
      supabase
        .from("audit_logs")
        .select("id, user_id, action, resource, request_id, metadata, created_at")
        .order("created_at", { ascending: false })
        .limit(data.limit),
    );
    if (data.search) auditQuery = auditQuery.ilike("action", `%${data.search}%`);

    let toolQuery = withFilters(
      supabase
        .from("tool_executions")
        .select("id, tool_slug, success, duration_ms, application, request_id, error, created_at")
        .order("created_at", { ascending: false })
        .limit(data.limit),
    );
    if (data.search) toolQuery = toolQuery.ilike("tool_slug", `%${data.search}%`);

    let requestQuery = withFilters(
      supabase
        .from("ai_requests")
        .select(
          "id, model_id, provider, intent, success, error, tools_used, request_id, created_at",
        )
        .order("created_at", { ascending: false })
        .limit(data.limit),
    );
    if (data.search) requestQuery = requestQuery.ilike("model_id", `%${data.search}%`);

    const [audit, tools, requests, admin] = await Promise.all([
      auditQuery,
      toolQuery,
      requestQuery,
      supabase
        .from("user_roles")
        .select("role")
        .eq("user_id", userId)
        .eq("role", "admin")
        .maybeSingle(),
    ]);

    if (audit.error) throw new Error(audit.error.message);

    return {
      isAdmin: !!admin.data,
      scope: admin.data ? ("all" as const) : ("own" as const),
      auditLogs: audit.data ?? [],
      toolExecutions: tools.data ?? [],
      aiRequests: requests.data ?? [],
    };
  });

export const listConversations = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase
      .from("conversations")
      .select("id, title, application, created_at, updated_at")
      .order("updated_at", { ascending: false })
      .limit(50);
    if (error) throw new Error(error.message);
    return data;
  });

export const listDocuments = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase
      .from("documents")
      .select(
        "id, title, file_type, status, chunk_count, application, error, created_at, source_filename, page_count, byte_size, attempts",
      )
      .order("created_at", { ascending: false })
      .limit(50);
    if (error) throw new Error(error.message);
    return data;
  });

export const ingestKnowledge = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        title: z.string().trim().min(1).max(200),
        text: z.string().trim().min(20).max(200_000),
        fileType: z.string().trim().max(32).optional(),
        application: z.string().trim().max(64).optional(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { ingestDocument } = await import("@/lib/brains/rag.server");
    return ingestDocument(context.supabase, context.userId, data);
  });

export const uploadKnowledgeFile = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        filename: z.string().trim().min(1).max(200),
        title: z.string().trim().max(200).optional(),
        base64: z.string().min(1).max(14_500_000),
        application: z.string().trim().max(64).optional(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const k = await import("@/lib/brains/knowledge");
    const type = k.detectFileType(data.filename);
    if (!type) throw new Error("Unsupported file type. Use PDF, DOCX, TXT, MD or CSV.");
    const bin = atob(data.base64);
    if (bin.length > k.KNOWLEDGE_LIMITS.maxFileBytes)
      throw new Error("File exceeds the 10 MB limit");
    const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
    if (!k.sniffMatches(type, bytes)) throw new Error("File contents do not match its extension");
    let pages;
    try {
      pages = await k.extractPages(type, bytes);
    } catch {
      throw new Error(
        "Could not read this file. It may be corrupted, encrypted or scanned without text.",
      );
    }
    const { ingestPages } = await import("@/lib/brains/rag.server");
    const { auditLog } = await import("@/lib/brains/permissions.server");
    const result = await ingestPages(context.supabase, context.userId, {
      title: data.title || data.filename.replace(/\.[^.]+$/, ""),
      pages,
      fileType: type,
      application: data.application,
      sourceFilename: data.filename,
      byteSize: bytes.length,
    });
    await auditLog(context.supabase, {
      userId: context.userId,
      action: "knowledge.ingest",
      resource: result.documentId,
      metadata: {
        file_type: type,
        bytes: bytes.length,
        chunks: result.chunks,
        duplicate: result.duplicate,
      },
    }).catch(() => undefined);
    return result;
  });

export const reindexKnowledge = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { reindexDocument } = await import("@/lib/brains/rag.server");
    return reindexDocument(context.supabase, context.userId, data.id);
  });

export const deleteKnowledge = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase.from("documents").delete().eq("id", data.id);
    if (error) throw new Error(error.message);
    const { auditLog } = await import("@/lib/brains/permissions.server");
    await auditLog(context.supabase, {
      userId: context.userId,
      action: "knowledge.delete",
      resource: data.id,
    }).catch(() => undefined);
    return { ok: true };
  });

export const updateMemory = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z.object({ id: z.string().uuid(), content: z.string().trim().min(3).max(2000) }).parse(input),
  )
  .handler(async ({ data, context }) => {
    const { embed } = await import("@/lib/brains/ai/provider.server");
    const { toVector } = await import("@/lib/brains/db.server");
    const embedding = await embed(data.content);
    const { error } = await context.supabase
      .from("memories")
      .update({ content: data.content, embedding: toVector(embedding) })
      .eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const getKnowledgeMetrics = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const [reqs, docs] = await Promise.all([
      context.supabase
        .from("ai_requests")
        .select("rag_ms, rag_candidates, rag_selected, citations_valid, citations_invalid, success")
        .not("rag_selected", "is", null)
        .order("created_at", { ascending: false })
        .limit(200),
      context.supabase.from("documents").select("status"),
    ]);
    const rows = reqs.data ?? [];
    const n = rows.length || 1;
    return {
      retrievals: rows.length,
      hitRate: rows.filter((r) => (r.rag_selected ?? 0) > 0).length / n,
      avgLatencyMs: Math.round(rows.reduce((a, r) => a + (r.rag_ms ?? 0), 0) / n),
      citationCoverage:
        rows.filter((r) => (r.rag_selected ?? 0) > 0 && (r.citations_valid ?? 0) > 0).length /
        (rows.filter((r) => (r.rag_selected ?? 0) > 0).length || 1),
      invalidCitations: rows.reduce((a, r) => a + (r.citations_invalid ?? 0), 0),
      modelErrors: rows.filter((r) => !r.success).length,
      failedDocuments: (docs.data ?? []).filter((d) => d.status === "failed").length,
    };
  });

export const getPersonality = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { loadPersonality } = await import("@/lib/brains/personality.server");
    return loadPersonality(context.supabase, context.userId);
  });

export const savePersonality = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        tone: z.string().trim().min(1).max(40),
        style: z.string().trim().min(1).max(40),
        responseLength: z.enum(["short", "medium", "long"]),
        formality: z.string().trim().min(1).max(40),
        language: z.string().trim().min(2).max(10),
        assistantName: z.string().trim().min(1).max(40),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase.from("personality_settings").upsert({
      user_id: context.userId,
      tone: data.tone,
      style: data.style,
      response_length: data.responseLength,
      formality: data.formality,
      language: data.language,
      assistant_name: data.assistantName,
    });
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const sendBrainMessage = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        message: z.string().trim().min(1).max(8000),
        conversationId: z.string().uuid().optional(),
        application: z.string().trim().max(64).optional(),
        page: z.string().trim().max(256).optional(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { runBrain } = await import("@/lib/brains/orchestrator.server");
    return runBrain(context.supabase, context.userId, data);
  });
