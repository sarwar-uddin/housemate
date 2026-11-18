import { z } from "zod";

// NEXT_PUBLIC_* values are inlined at build time, so each must be read by its
// full literal name (no dynamic process.env[key]).
const flag = z
  .enum(["true", "false"])
  .default("false")
  .transform((v) => v === "true");

export const env = z
  .object({
    supabaseUrl: z.url(),
    supabaseKey: z.string().min(1),
    // Google sign-in: on once a Google OAuth client is configured in Supabase.
    googleAuth: flag,
    // Email + password test accounts. Local development and e2e tests only;
    // the hosted Supabase project has the email provider switched off.
    testPasswordAuth: flag,
  })
  .parse({
    supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL,
    supabaseKey: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    googleAuth: process.env.NEXT_PUBLIC_AUTH_GOOGLE,
    testPasswordAuth: process.env.NEXT_PUBLIC_AUTH_TEST_PASSWORD,
  });
