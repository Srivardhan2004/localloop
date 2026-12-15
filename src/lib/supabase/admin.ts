import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { getSupabaseServiceRoleEnv } from "./env";

/**
 * Server-only Supabase client using the Service Role key.
 * Bypasses RLS strictly for trusted server operations (e.g. role assignment during signup,
 * mobile-number login email lookup, and audit logging).
 */
export function createAdminClient() {
  if (typeof window !== "undefined") {
    throw new Error("createAdminClient must never be called in the browser.");
  }

  const { url, serviceRoleKey } = getSupabaseServiceRoleEnv();
  if (!url || !serviceRoleKey) {
    throw new Error(
      "Missing SUPABASE_SERVICE_ROLE_KEY or NEXT_PUBLIC_SUPABASE_URL in .env.local."
    );
  }

  return createSupabaseClient(url, serviceRoleKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}
