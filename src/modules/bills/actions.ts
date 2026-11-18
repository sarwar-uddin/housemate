"use server";

import { revalidatePath } from "next/cache";
import {
  AllocationError,
  checkFixedAmounts,
  splitPercentage,
} from "@/domain/allocate";
import { billShares, ruleFor } from "@/domain/bills";
import { monthOf, todayInDhaka } from "@/domain/dates";
import { parseTaka } from "@/domain/money";
import { friendlyError } from "@/lib/errors";
import { createClient } from "@/lib/supabase/server";
import { getCurrentUser } from "@/modules/auth/session";
import { getExpenseFormData } from "@/modules/expenses/queries";
import { parsePercent } from "@/modules/expenses/shares";
import { kickPush } from "@/modules/push/kick";
import { getBill } from "./queries";
import { billSchema, recordSchema, resplitSchema } from "./schemas";

export type Result = { ok: true } | { ok: false; error: string };

const first = (e: { issues: { message: string }[] }) =>
  e.issues[0]?.message ?? "Please check the form.";

function allocationMessage(error: unknown): string {
  if (error instanceof AllocationError) {
    return error.code === "FIXED_MISMATCH"
      ? "The shares must add up to the bill's amount."
      : error.message;
  }
  throw error;
}

export async function saveBill(input: unknown): Promise<Result> {
  await getCurrentUser();
  const parsed = billSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: first(parsed.error) };
  const v = parsed.data;
  const expected = parseTaka(v.expected);
  if (!expected.ok) return { ok: false, error: expected.error };
  if (expected.poisha === 0)
    return { ok: false, error: "The expected amount can't be zero." };

  const { residents, categories } = await getExpenseFormData(v.householdId);
  if (!categories.some((c) => c.id === v.categoryId && c.kind === "fixed")) {
    return { ok: false, error: "Choose a bill category." };
  }

  let shares: { member_id: string; amount?: number; basis_points?: number }[] =
    [];
  try {
    if (v.method === "percentage") {
      const rows = [];
      for (const r of residents) {
        const bp = parsePercent(v.percents[r.id] ?? "");
        if (bp === null)
          return {
            ok: false,
            error: "Percentages are numbers like 40 or 33.33.",
          };
        if (bp > 0)
          rows.push({ key: r.id, order: r.sortOrder, basisPoints: bp });
      }
      splitPercentage(expected.poisha, rows); // validates the total is 100%
      shares = rows.map((r) => ({
        member_id: r.key,
        basis_points: r.basisPoints,
      }));
    } else if (v.method === "fixed_amount") {
      const rows = [];
      for (const r of residents) {
        const text = v.amounts[r.id] ?? "";
        if (!text.trim()) continue;
        const a = parseTaka(text);
        if (!a.ok) return { ok: false, error: a.error };
        if (a.poisha > 0) rows.push({ key: r.id, amount: a.poisha });
      }
      if (rows.length === 0)
        return { ok: false, error: "Enter each person's share." };
      checkFixedAmounts(expected.poisha, rows);
      shares = rows.map((r) => ({ member_id: r.key, amount: r.amount }));
    }
  } catch (error) {
    return { ok: false, error: allocationMessage(error) };
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc("save_bill", {
    p_household_id: v.householdId,
    // null creates a new bill (the generated type can't express a nullable argument)
    p_bill_id: v.billId as string,
    p_category_id: v.categoryId,
    p_name: v.name,
    p_expected: expected.poisha,
    p_due_day: v.dueDay,
    p_active: v.active,
    p_method: v.method,
    p_effective_from: v.effectiveFrom,
    p_shares: shares,
    p_notes: v.notes,
  });
  if (error) return { ok: false, error: friendlyError(error) };
  revalidatePath("/expenses/bills");
  return { ok: true };
}

export async function recordBill(input: unknown): Promise<Result> {
  await getCurrentUser();
  const parsed = recordSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: first(parsed.error) };
  const v = parsed.data;
  const amount = parseTaka(v.amount);
  if (!amount.ok) return { ok: false, error: amount.error };
  if (amount.poisha === 0)
    return { ok: false, error: "The amount can't be zero." };
  if (v.paidOn > todayInDhaka())
    return { ok: false, error: "The date paid can't be in the future." };

  const [bill, { residents, usesFund }] = await Promise.all([
    getBill(v.householdId, v.billId),
    getExpenseFormData(v.householdId),
  ]);
  if (!bill) return { ok: false, error: "Bill not found." };
  const rule = ruleFor(bill.rules, monthOf(v.paidOn));
  if (!rule)
    return {
      ok: false,
      error: "This bill's split doesn't start until a later month.",
    };
  if (v.payer === "fund" && !usesFund)
    return { ok: false, error: "This household doesn't use a fund." };

  let split: ReturnType<typeof billShares>;
  try {
    split = billShares(amount.poisha, bill.expected, rule, residents);
  } catch (error) {
    return { ok: false, error: allocationMessage(error) };
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc("record_bill", {
    p_bill_id: bill.id,
    p_amount: amount.poisha,
    p_paid_on: v.paidOn,
    p_payer_type: v.payer === "fund" ? "fund" : "member",
    p_paid_by: v.payer === "fund" ? undefined : v.payer,
    p_method: rule.method,
    p_needs_allocation: split.needsAllocation,
    p_shares: split.shares.map((s) => ({
      member_id: s.memberId,
      amount: s.amount,
      weight: s.weight,
    })),
    p_for_month: v.forMonth ?? undefined,
    p_reference: v.reference,
  });
  if (error) {
    if (error.code === "23505")
      return {
        ok: false,
        error: `${bill.name} is already recorded for this month.`,
      };
    return { ok: false, error: friendlyError(error) };
  }
  revalidatePath("/expenses/bills");
  revalidatePath("/expenses");
  kickPush();
  return { ok: true };
}

export async function resplitBill(input: unknown): Promise<Result> {
  await getCurrentUser();
  const parsed = resplitSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: first(parsed.error) };
  const supabase = await createClient();
  const { data: expense, error: readError } = await supabase
    .from("expenses")
    .select("id, amount")
    .eq("id", parsed.data.expenseId)
    .single();
  if (readError) return { ok: false, error: friendlyError(readError) };

  const rows = [];
  for (const [memberId, text] of Object.entries(parsed.data.amounts)) {
    if (!text.trim()) continue;
    const a = parseTaka(text);
    if (!a.ok) return { ok: false, error: a.error };
    if (a.poisha > 0) rows.push({ key: memberId, amount: a.poisha });
  }
  try {
    checkFixedAmounts(expense.amount, rows);
  } catch (error) {
    return { ok: false, error: allocationMessage(error) };
  }
  const { error } = await supabase.rpc("resplit_bill", {
    p_expense_id: expense.id,
    p_shares: rows.map((r) => ({
      member_id: r.key,
      amount: r.amount,
      weight: r.amount,
    })),
  });
  if (error) return { ok: false, error: friendlyError(error) };
  revalidatePath(`/expenses/${expense.id}`);
  return { ok: true };
}
