"use server";

import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { getCurrentUser } from "@/modules/auth/session";
import { pushConfigured, sendTo } from "./server";

const subscriptionSchema = z.object({
  endpoint: z.url().startsWith("https://"),
  keys: z.object({
    p256dh: z.string().min(1).max(200),
    auth: z.string().min(1).max(100),
  }),
  userAgent: z.string().max(300).optional(),
});

export async function savePushSubscription(
  input: unknown,
): Promise<{ ok: boolean; error?: string }> {
  await getCurrentUser();
  const parsed = subscriptionSchema.safeParse(input);
  if (!parsed.success)
    return { ok: false, error: "This phone gave an unexpected subscription." };
  const supabase = await createClient();
  // one row per phone: remove any old row for this endpoint first (RLS: only your own)
  await supabase
    .from("push_subscriptions")
    .delete()
    .eq("endpoint", parsed.data.endpoint);
  const { error } = await supabase.from("push_subscriptions").insert({
    endpoint: parsed.data.endpoint,
    p256dh: parsed.data.keys.p256dh,
    auth: parsed.data.keys.auth,
    user_agent: parsed.data.userAgent,
  });
  return error
    ? { ok: false, error: "Couldn't save this phone. Please try again." }
    : { ok: true };
}

export async function removePushSubscription(endpoint: string): Promise<void> {
  await getCurrentUser();
  const supabase = await createClient();
  await supabase.from("push_subscriptions").delete().eq("endpoint", endpoint);
}

/**
 * Sends a test straight to this phone. Reports only what the push service
 * said: "accepted" means it will try to deliver, not that it was seen.
 */
export async function sendTestPush(
  endpoint: string,
): Promise<{ ok: boolean; message: string }> {
  const user = await getCurrentUser();
  if (!pushConfigured())
    return {
      ok: false,
      message: "Phone notifications aren't set up on the server yet.",
    };
  const db = createAdminClient();
  const { data } = await db
    .from("push_subscriptions")
    .select("id, endpoint, p256dh, auth")
    .eq("user_id", user.id)
    .eq("endpoint", endpoint)
    .is("disabled_at", null)
    .maybeSingle();
  if (!data)
    return {
      ok: false,
      message:
        "This phone isn't registered. Turn notifications off and on again.",
    };
  const outcome = await sendTo(
    data,
    JSON.stringify({
      title: "Housemate test",
      body: "Notifications work on this phone.",
      href: "/notifications",
      tag: "test",
    }),
  );
  return outcome.ok
    ? {
        ok: true,
        message:
          "Sent. Your phone's notification service accepted it; it should appear in a moment.",
      }
    : {
        ok: false,
        message:
          "Your phone's notification service refused it. Try turning notifications off and on again.",
      };
}
