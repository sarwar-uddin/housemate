import "server-only";
import { type BillRule, ruleFor } from "@/domain/bills";
import { addMonths } from "@/domain/dates";
import { createClient } from "@/lib/supabase/server";

export type Bill = {
  id: string;
  name: string;
  categoryId: string;
  categoryName: string;
  expected: number;
  dueDay: number;
  active: boolean;
  notes: string | null;
  rules: BillRule[];
};

export type BillInstance = {
  id: string;
  amount: number;
  paidOn: string | null;
  payerType: "member" | "fund" | "unpaid";
  paidBy: string | null;
  forMonth: string | null;
  needsAllocation: boolean;
};

export async function getBills(householdId: string) {
  const supabase = await createClient();
  const [bills, rules] = await Promise.all([
    supabase
      .from("recurring_expenses")
      .select(
        "id, name, category_id, expected_amount, due_day, active, notes, category:expense_categories(name)",
      )
      .eq("household_id", householdId)
      .order("due_day"),
    supabase
      .from("recurring_expense_rules")
      .select(
        "recurring_expense_id, effective_from, method, shares:recurring_expense_rule_shares(member_id, amount, basis_points)",
      )
      .eq("household_id", householdId),
  ]);
  if (bills.error) throw bills.error;
  if (rules.error) throw rules.error;
  return bills.data.map(
    (b): Bill => ({
      id: b.id,
      name: b.name,
      categoryId: b.category_id,
      categoryName: b.category?.name ?? "",
      expected: b.expected_amount,
      dueDay: b.due_day,
      active: b.active,
      notes: b.notes,
      rules: rules.data
        .filter((r) => r.recurring_expense_id === b.id)
        .map((r) => ({
          effectiveFrom: r.effective_from,
          method: r.method as BillRule["method"],
          shares: r.shares.map((s) => ({
            memberId: s.member_id,
            amount: s.amount,
            basisPoints: s.basis_points,
          })),
        })),
    }),
  );
}

export async function getBill(householdId: string, id: string) {
  return (await getBills(householdId)).find((b) => b.id === id) ?? null;
}

/** Each bill's record for `month` (not voided), if it has been entered. */
export async function getBillInstances(householdId: string, month: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("expenses")
    .select(
      "id, recurring_expense_id, amount, paid_on, payer_type, paid_by_member_id, for_month, needs_allocation",
    )
    .eq("household_id", householdId)
    .not("recurring_expense_id", "is", null)
    .is("voided_at", null)
    .gte("expense_date", month)
    .lt("expense_date", addMonths(month, 1));
  if (error) throw error;
  return new Map(
    data.map((e) => [
      e.recurring_expense_id as string,
      {
        id: e.id,
        amount: e.amount,
        paidOn: e.paid_on,
        payerType: e.payer_type,
        paidBy: e.paid_by_member_id,
        forMonth: e.for_month,
        needsAllocation: e.needs_allocation,
      } satisfies BillInstance,
    ]),
  );
}

export { ruleFor };
