import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { NotificationType } from "./types";

export async function getUnreadCount(memberId: string) {
  const supabase = await createClient();
  const { count, error } = await supabase
    .from("notifications")
    .select("id", { count: "exact", head: true })
    .eq("member_id", memberId)
    .is("read_at", null);
  if (error) throw error;
  return count ?? 0;
}

export async function getNotifications(memberId: string) {
  const supabase = await createClient();
  const [list, prefs] = await Promise.all([
    supabase
      .from("notifications")
      .select("id, type, title, body, data, created_at, read_at")
      .eq("member_id", memberId)
      .order("created_at", { ascending: false })
      .limit(50),
    supabase
      .from("notification_preferences")
      .select("type, in_app, push")
      .eq("member_id", memberId),
  ]);
  if (list.error) throw list.error;
  if (prefs.error) throw prefs.error;
  return {
    items: list.data.map((n) => ({
      id: n.id,
      type: n.type as NotificationType,
      title: n.title,
      body: n.body,
      href: ((n.data as { href?: string } | null)?.href ?? "/").startsWith("/")
        ? ((n.data as { href?: string }).href ?? "/")
        : "/",
      createdAt: n.created_at,
      read: Boolean(n.read_at),
    })),
    prefs: new Map(
      prefs.data.map((p) => [p.type, { inApp: p.in_app, push: p.push }]),
    ),
  };
}
