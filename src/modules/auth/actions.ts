"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { env } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";

export type AuthState = { error?: string };

const credentials = z.object({
  email: z
    .string()
    .trim()
    .toLowerCase()
    .pipe(z.email("Please enter a valid email address.")),
  password: z.string().min(8, "Passwords are at least 8 characters."),
});

function authMessage(message: string): string {
  if (/invalid login credentials/i.test(message))
    return "Wrong email or password.";
  if (/already registered/i.test(message))
    return "That account already exists. Sign in instead.";
  return message; // includes the invite-only hook's own message
}

/** Test accounts (email + password). Only available when the flag is on. */
export async function passwordAuth(
  _prev: AuthState,
  formData: FormData,
): Promise<AuthState> {
  if (!env.testPasswordAuth)
    return { error: "Password sign-in is turned off." };
  const parsed = credentials.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
  });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message };

  const supabase = await createClient();
  const { error } =
    formData.get("mode") === "sign-up"
      ? await supabase.auth.signUp(parsed.data)
      : await supabase.auth.signInWithPassword(parsed.data);
  if (error) return { error: authMessage(error.message) };
  redirect("/");
}

export async function googleSignIn(): Promise<void> {
  if (!env.googleAuth)
    redirect("/sign-in?error=Google+sign-in+is+not+set+up+yet.");
  const origin = (await headers()).get("origin") ?? "";
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo: `${origin}/auth/callback` },
  });
  if (error || !data.url) {
    redirect(
      `/sign-in?error=${encodeURIComponent(error?.message ?? "Could not start Google sign-in.")}`,
    );
  }
  redirect(data.url);
}

export async function signOut(): Promise<void> {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/sign-in");
}
