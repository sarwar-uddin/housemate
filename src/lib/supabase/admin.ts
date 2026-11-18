import "server-only";
import { createClient } from "@supabase/supabase-js";
import { env } from "@/lib/env";
import type { Database } from "./database.types";

/**
 * Service-role client: bypasses RLS. Used ONLY by the scheduled reminder job and
 * the push sender, which act for the whole app rather than for one person.
 * Never import this from anything a page or a resident's action calls.
 */
export function createAdminClient() {
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!key) throw new Error("SUPABASE_SECRET_KEY is not set");
  return createClient<Database>(env.supabaseUrl, key, {
    auth: { persistSession: false },
  });
}
