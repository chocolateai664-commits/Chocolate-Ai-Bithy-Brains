import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import type { Db } from "./db.server";

/**
 * Builds a Supabase client scoped to the caller's bearer token, so every query
 * runs under that user's RLS identity. A client-supplied `userId` is never
 * trusted — the identity comes from the verified token.
 */
export async function authenticateRequest(
  request: Request,
): Promise<{ db: Db; userId: string } | null> {
  const header = request.headers.get("authorization") ?? "";
  const token = header.toLowerCase().startsWith("bearer ") ? header.slice(7).trim() : "";
  if (!token) return null;

  const url = process.env["SUPABASE_URL"];
  const key = process.env["SUPABASE_PUBLISHABLE_KEY"];
  const serviceRoleKey = process.env["SUPABASE_SERVICE_ROLE_KEY"];
  const hasLiveSupabaseCredentials = Boolean(url) || Boolean(key) || Boolean(serviceRoleKey);
  const isSandboxDemoAllowed =
    process.env["NODE_ENV"] !== "production" && !hasLiveSupabaseCredentials;
  const isDemoToken =
    token === "mock-demo-jwt.token.here" || token.toLowerCase().includes("mock-demo");

  if (isDemoToken) {
    if (!isSandboxDemoAllowed) return null;
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    return { db: supabaseAdmin, userId: "00000000-0000-4000-8000-000000000001" };
  }

  if (!url || !key) return null;

  const db = createClient<Database>(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: {
      fetch: (input, init) => {
        const headers = new Headers(init?.headers);
        headers.set("apikey", key);
        headers.set("Authorization", `Bearer ${token}`);
        return fetch(input, { ...init, headers });
      },
    },
  });

  const { data, error } = await db.auth.getUser(token);
  if (error || !data.user) return null;
  return { db, userId: data.user.id };
}

/**
 * Deprecated: process-local rate limiting.
 * Use `enforceChatRateLimit` / `enforceToolRateLimit` from `./ratelimit.server`,
 * which keep counters in Postgres so limits hold across worker instances.
 */
const buckets = new Map<string, { count: number; resetAt: number }>();

export function rateLimit(key: string, limit = 30, windowMs = 60_000): boolean {
  const now = Date.now();
  const bucket = buckets.get(key);
  if (!bucket || bucket.resetAt < now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (bucket.count >= limit) return false;
  bucket.count += 1;
  return true;
}
