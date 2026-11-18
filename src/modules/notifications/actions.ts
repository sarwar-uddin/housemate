"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { requireMembership } from "@/modules/households/queries";
import { NOTIFICATION_TYPES } from "./types";

export async function openNotification(formData: FormData): Promise<void> {
  await requireMembership();
  const id = z.uuid().parse(formData.get("id"));
  const href = String(formData.get("href") ?? "/");
  const supabase = await createClient();
  await supabase
    .from("notifications")
    .update({ read_at: new Date().toISOString() })
    .eq("id", id)
    .is("read_at", null);
  revalidatePath("/", "layout");
  // only ever go to a page inside the app
  redirect(href.startsWith("/") && !href.startsWith("//") ? href : "/");
}

export async function markAllRead(): Promise<void> {
  const me = await requireMembership();
  const supabase = await createClient();
  await supabase
    .from("notifications")
    .update({ read_at: new Date().toISOString() })
    .eq("member_id", me.memberId)
    .is("read_at", null);
  revalidatePath("/", "layout");
}

const prefSchema = z.object({
  type: z.enum(
    Object.keys(NOTIFICATION_TYPES) as [
      keyof typeof NOTIFICATION_TYPES,
      ...(keyof typeof NOTIFICATION_TYPES)[],
    ],
  ),
  inApp: z.boolean(),
});

export async function setPreference(input: unknown): Promise<{ ok: boolean }> {
  const me = await requireMembership();
  const parsed = prefSchema.safeParse(input);
  if (!parsed.success) return { ok: false };
  const supabase = await createClient();
  // Update first; insert only if there's no row yet. (An upsert would also try
  // to rewrite the key columns, which residents aren't allowed to change.)
  const updated = await supabase
    .from("notification_preferences")
    .update({ in_app: parsed.data.inApp })
    .eq("member_id", me.memberId)
    .eq("type", parsed.data.type)
    .select("type");
  let error = updated.error;
  if (!error && (updated.data ?? []).length === 0) {
    ({ error } = await supabase.from("notification_preferences").insert({
      household_id: me.householdId,
      member_id: me.memberId,
      type: parsed.data.type,
      in_app: parsed.data.inApp,
    }));
  }
  revalidatePath("/notifications");
  return { ok: !error };
}
