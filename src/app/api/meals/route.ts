import { type NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { applyMealClear, applyMealSave } from "@/modules/meals/save";

/**
 * Meal saves from the meal screen. A plain endpoint (rather than a server
 * action) so the browser can send it with `keepalive`, which finishes even when
 * the page is being closed or reloaded: a tap is never lost on the way out.
 */
export async function POST(request: NextRequest) {
  // only from our own pages (the session cookie is SameSite=Lax as well)
  const origin = request.headers.get("origin");
  const host =
    request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  if (!origin || !host || new URL(origin).host !== host) {
    return NextResponse.json(
      { ok: false, error: "Not allowed" },
      { status: 403 },
    );
  }
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims?.sub)
    return NextResponse.json(
      { ok: false, error: "Please sign in again." },
      { status: 401 },
    );

  const body: unknown = await request.json().catch(() => null);
  const action = (body as { action?: string } | null)?.action;
  const result =
    action === "save"
      ? await applyMealSave(body)
      : action === "clear"
        ? await applyMealClear(body)
        : { ok: false as const, error: "Invalid request" };
  return NextResponse.json(result, { status: result.ok ? 200 : 400 });
}
