import { NextResponse } from "next/server";
import { authorizedJob } from "@/modules/push/auth";
import { dispatchNow } from "@/modules/push/server";

// Sends queued phone notifications. Called by the scheduled job; protected by CRON_SECRET.
export async function POST(request: Request) {
  if (!authorizedJob(request))
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  return NextResponse.json(await dispatchNow());
}
