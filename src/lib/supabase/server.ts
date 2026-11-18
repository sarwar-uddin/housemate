import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { connection } from "next/server";
import { env } from "@/lib/env";
import type { Database } from "./database.types";

/**
 * Supabase client acting as the signed-in user (their cookie session), so every
 * query goes through Row Level Security. There is deliberately no service-role
 * client in the app.
 */
export async function createClient() {
  // Household data is always read at request time, never prerendered or
  // prefetched from a session (and the Supabase client reads the clock as it
  // starts, which prerendering forbids).
  await connection();
  const cookieStore = await cookies();
  return createServerClient<Database>(env.supabaseUrl, env.supabaseKey, {
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll(list) {
        try {
          for (const { name, value, options } of list) {
            cookieStore.set(name, value, options);
          }
        } catch {
          // Called from a Server Component, where cookies are read-only.
          // The proxy refreshes the session on every request instead.
        }
      },
    },
  });
}
