import "server-only";
import { createClient } from "@/lib/supabase/server";

export type ShoppingItem = {
  id: string;
  name: string;
  quantity: string | null;
  note: string | null;
  assignedTo: string | null;
  status: "open" | "bought" | "cancelled";
  boughtAt: string | null;
  boughtBy: string | null;
  expenseId: string | null;
};

export async function getShopping(householdId: string) {
  const supabase = await createClient();
  const twoWeeksAgo = new Date(Date.now() - 14 * 86_400_000).toISOString();
  const [open, bought] = await Promise.all([
    supabase
      .from("shopping_items")
      .select(
        "id, name, quantity, note, assigned_to_member_id, status, bought_at, bought_by_member_id, expense_id",
      )
      .eq("household_id", householdId)
      .eq("status", "open")
      .order("created_at"),
    supabase
      .from("shopping_items")
      .select(
        "id, name, quantity, note, assigned_to_member_id, status, bought_at, bought_by_member_id, expense_id",
      )
      .eq("household_id", householdId)
      .eq("status", "bought")
      .gte("bought_at", twoWeeksAgo)
      .order("bought_at", { ascending: false }),
  ]);
  if (open.error) throw open.error;
  if (bought.error) throw bought.error;
  const map = (rows: NonNullable<typeof open.data>): ShoppingItem[] =>
    rows.map((r) => ({
      id: r.id,
      name: r.name,
      quantity: r.quantity,
      note: r.note,
      assignedTo: r.assigned_to_member_id,
      status: r.status,
      boughtAt: r.bought_at,
      boughtBy: r.bought_by_member_id,
      expenseId: r.expense_id,
    }));
  return { open: map(open.data), bought: map(bought.data) };
}

export async function getItemsByIds(householdId: string, ids: string[]) {
  if (ids.length === 0) return [];
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("shopping_items")
    .select("id, name, quantity")
    .eq("household_id", householdId)
    .eq("status", "open")
    .in("id", ids);
  if (error) throw error;
  return data;
}
