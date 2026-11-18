import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { authorizedJob } from "@/modules/push/auth";
import { dispatchNow } from "@/modules/push/server";

// The daily job (09:00 Dhaka, see vercel.json): create today's reminders for
// every household, then send whatever is queued. Vercel Cron calls it with
// "Authorization: Bearer $CRON_SECRET".
export async function GET(request: Request) {
  if (!authorizedJob(request))
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const db = createAdminClient();
  const { data: created, error } = await db.rpc("run_daily_reminders", {});
  if (error)
    return NextResponse.json({ error: error.message }, { status: 500 });
  const sent = await dispatchNow();
  return NextResponse.json({ remindersCreated: created, ...sent });
}
