import "server-only";
import { sendNotification, setVapidDetails } from "web-push";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  dispatchQueued,
  type SendOutcome,
  type Subscription,
} from "./dispatch";

export function pushConfigured() {
  return Boolean(
    process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY &&
      process.env.VAPID_PRIVATE_KEY &&
      process.env.VAPID_SUBJECT,
  );
}

function configure() {
  setVapidDetails(
    process.env.VAPID_SUBJECT as string,
    process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY as string,
    process.env.VAPID_PRIVATE_KEY as string,
  );
}

export async function sendTo(
  sub: Subscription,
  payload: string,
): Promise<SendOutcome> {
  configure();
  try {
    await sendNotification(
      { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
      payload,
      {
        TTL: 60 * 60 * 24,
        urgency: "normal",
      },
    );
    return { ok: true };
  } catch (error) {
    const status = (error as { statusCode?: number }).statusCode;
    return { ok: false, gone: status === 404 || status === 410 };
  }
}

/** Send every queued notification (service role). Safe to call often. */
export async function dispatchNow() {
  if (!pushConfigured()) return { accepted: 0, failed: 0 };
  const db = createAdminClient();
  return dispatchQueued({
    queued: async () => {
      const { data, error } = await db
        .from("notifications")
        .select(
          "id, title, body, data, member:household_members!inner(user_id)",
        )
        .eq("push_status", "queued")
        .order("created_at")
        .limit(200);
      if (error) throw error;
      return data
        .filter((n) => n.member?.user_id)
        .map((n) => ({
          id: n.id,
          userId: n.member?.user_id as string,
          title: n.title,
          body: n.body,
          href: (n.data as { href?: string } | null)?.href ?? "/",
        }));
    },
    subscriptionsFor: async (userId) => {
      const { data, error } = await db
        .from("push_subscriptions")
        .select("id, endpoint, p256dh, auth")
        .eq("user_id", userId)
        .is("disabled_at", null);
      if (error) throw error;
      return data;
    },
    send: sendTo,
    markNotification: async (id, status) => {
      await db
        .from("notifications")
        .update({ push_status: status })
        .eq("id", id);
    },
    markSubscription: async (id, outcome) => {
      if (outcome === "ok") {
        await db
          .from("push_subscriptions")
          .update({
            last_success_at: new Date().toISOString(),
            failure_count: 0,
          })
          .eq("id", id);
      } else if (outcome === "gone") {
        await db
          .from("push_subscriptions")
          .update({ disabled_at: new Date().toISOString() })
          .eq("id", id);
      }
    },
  });
}
