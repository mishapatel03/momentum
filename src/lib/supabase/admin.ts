import "server-only";

import { createClient } from "@supabase/supabase-js";

import { getPublicEnv } from "@/lib/env";

import type { Database } from "./database.types";

/**
 * Supabase client with the secret key: it BYPASSES Row Level Security.
 * Only for server code that has no user session (the Gmail ingest endpoint),
 * and every query must scope itself to the owner's user id explicitly.
 */
export function createAdminClient(secretKey: string) {
  return createClient<Database>(getPublicEnv().NEXT_PUBLIC_SUPABASE_URL, secretKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
