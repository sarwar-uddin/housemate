import { type NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

// Google sends people back here with a one-time code; swap it for a session.
export async function GET(request: NextRequest) {
  const url = request.nextUrl;
  const code = url.searchParams.get("code");
  // Supabase passes the invite-only hook's refusal back as error_description.
  const failure = url.searchParams.get("error_description");

  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) return NextResponse.redirect(new URL("/", url.origin));
  }
  const target = new URL("/sign-in", url.origin);
  target.searchParams.set(
    "error",
    failure ?? "Sign-in did not complete. Please try again.",
  );
  return NextResponse.redirect(target);
}
