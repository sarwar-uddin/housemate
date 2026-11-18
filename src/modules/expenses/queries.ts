import "server-only";
import { addMonths } from "@/domain/dates";
import { createClient } from "@/lib/supabase/server";

export type Category = {
  id: string;
  name: string;
  kind: "fixed" | "electricity" | "grocery" | "other";
  inMealPool: boolean;
};
export type Resident = { id: string; name: string; sortOrder: number };

export async function getExpenseFormData(householdId: string) {
  const supabase = await createClient();
  const [categories, members, household] = await Promise.all([
    supabase
      .from("expense_categories")
      .select("id, name, kind, in_meal_pool")
      .eq("household_id", householdId)
      .eq("active", true)
      .order("sort_order"),
    supabase
      .from("household_members")
      .select("id, display_name, sort_order")
      .eq("household_id", householdId)
      .eq("status", "active")
      .order("sort_order"),
    supabase
      .from("households")
      .select("uses_fund, fund_keeper_member_id")
      .eq("id", householdId)
      .single(),
  ]);
  if (categories.error) throw categories.error;
  if (members.error) throw members.error;
  if (household.error) throw household.error;
  const residents: Resident[] = members.data.map((m) => ({
    id: m.id,
    name: m.display_name,
    sortOrder: m.sort_order,
  }));
  return {
    categories: categories.data.map(
      (c): Category => ({
        id: c.id,
        name: c.name,
        kind: c.kind,
        inMealPool: c.in_meal_pool,
      }),
    ),
    residents,
    usesFund: household.data.uses_fund,
    managerName:
      residents.find((r) => r.id === household.data.fund_keeper_member_id)
        ?.name ?? null,
  };
}

const EXPENSE_COLUMNS =
  "id, description, amount, expense_date, for_month, payer_type, paid_by_member_id, allocation_method, needs_allocation, reference, notes, created_by, created_at, voided_at, void_reason, recurring_expense_id, period_id, category:expense_categories(id, name, kind, in_meal_pool)";

export async function getExpensesForMonth(householdId: string, month: string) {
  const supabase = await createClient();
  const [expenses, members, period] = await Promise.all([
    supabase
      .from("expenses")
      .select(EXPENSE_COLUMNS)
      .eq("household_id", householdId)
      .gte("expense_date", month)
      .lt("expense_date", addMonths(month, 1))
      .order("expense_date", { ascending: false })
      .order("created_at", { ascending: false }),
    supabase
      .from("household_members")
      .select("id, display_name")
      .eq("household_id", householdId),
    supabase
      .from("accounting_periods")
      .select("status")
      .eq("household_id", householdId)
      .eq("month", month)
      .maybeSingle(),
  ]);
  if (expenses.error) throw expenses.error;
  if (members.error) throw members.error;
  if (period.error) throw period.error;
  return {
    expenses: expenses.data,
    names: new Map(members.data.map((m) => [m.id, m.display_name])),
    locked: period.data?.status === "finalized",
  };
}

export async function getExpense(householdId: string, id: string) {
  const supabase = await createClient();
  const { data: expense, error } = await supabase
    .from("expenses")
    .select(EXPENSE_COLUMNS)
    .eq("household_id", householdId)
    .eq("id", id)
    .maybeSingle();
  if (error) throw error;
  if (!expense) return null;

  const [allocations, members, period, history, creator] = await Promise.all([
    supabase
      .from("expense_allocations")
      .select("member_id, amount, weight")
      .eq("expense_id", id),
    supabase
      .from("household_members")
      .select("id, display_name, sort_order")
      .eq("household_id", householdId)
      .order("sort_order"),
    supabase
      .from("accounting_periods")
      .select("status")
      .eq("id", expense.period_id)
      .single(),
    supabase
      .from("activity_logs")
      .select("id, summary, created_at")
      .eq("entity_type", "expenses")
      .eq("entity_id", id)
      .not("summary", "is", null)
      .order("id"),
    supabase
      .from("profiles")
      .select("display_name")
      .eq("id", expense.created_by)
      .maybeSingle(),
  ]);
  for (const r of [allocations, members, period, history, creator])
    if (r.error) throw r.error;
  const names = new Map(
    (members.data ?? []).map((m) => [m.id, m.display_name]),
  );
  const order = new Map((members.data ?? []).map((m) => [m.id, m.sort_order]));
  return {
    expense,
    shares: (allocations.data ?? [])
      .map((a) => ({
        memberId: a.member_id,
        name: names.get(a.member_id) ?? "",
        amount: a.amount,
        weight: a.weight,
      }))
      .sort(
        (a, b) => (order.get(a.memberId) ?? 0) - (order.get(b.memberId) ?? 0),
      ),
    names,
    locked: period.data?.status === "finalized",
    history: history.data ?? [],
    creatorName: creator.data?.display_name ?? "Someone",
  };
}
