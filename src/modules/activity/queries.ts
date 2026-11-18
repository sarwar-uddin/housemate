import "server-only";
import { createClient } from "@/lib/supabase/server";

export type ActivityItem = { id: number; summary: string; createdAt: string };

/**
 * The household's activity feed: the plain-English line written with every
 * change. One action can touch several rows (e.g. marking five days as no
 * meals), all carrying the same sentence; those are shown once.
 */
export async function getActivity(
  householdId: string,
  { limit = 50, before }: { limit?: number; before?: number } = {},
) {
  const supabase = await createClient();
  let query = supabase
    .from("activity_logs")
    .select("id, summary, created_at")
    .eq("household_id", householdId)
    .not("summary", "is", null)
    .order("id", { ascending: false })
    .limit(limit * 3);
  if (before) query = query.lt("id", before);
  const { data, error } = await query;
  if (error) throw error;

  const items: ActivityItem[] = [];
  const seen = new Set<string>();
  for (const row of data) {
    const key = `${row.summary}|${row.created_at}`;
    if (seen.has(key)) continue;
    seen.add(key);
    items.push({
      id: row.id,
      summary: row.summary as string,
      createdAt: row.created_at,
    });
    if (items.length === limit) break;
  }
  return { items, more: data.length === limit * 3 || items.length === limit };
}
