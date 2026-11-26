import "server-only";
import { addMonths } from "@/domain/dates";
import type { SpendingRow } from "@/domain/insights";
import { createClient } from "@/lib/supabase/server";

/** A month's expenses with their category name, for "where the money went". */
export async function getSpendingRows(
  householdId: string,
  month: string,
): Promise<SpendingRow[]> {
  const db = await createClient();
  const { data, error } = await db
    .from("expenses")
    .select("amount, voided_at, category:expense_categories(name)")
    .eq("household_id", householdId)
    .gte("expense_date", month)
    .lt("expense_date", addMonths(month, 1));
  if (error) throw error;
  return (data ?? []).map((e) => ({
    category: e.category?.name ?? null,
    amount: e.amount,
    voided: Boolean(e.voided_at),
  }));
}
