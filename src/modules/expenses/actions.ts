"use server";

import { revalidatePath } from "next/cache";
import { todayInDhaka } from "@/domain/dates";
import { parseTaka } from "@/domain/money";
import { friendlyError } from "@/lib/errors";
import { createClient } from "@/lib/supabase/server";
import { getCurrentUser } from "@/modules/auth/session";
import { getExpenseFormData } from "./queries";
import { DEFAULT_DESCRIPTION, expenseSchema } from "./schemas";
import { computeShares } from "./shares";

export type ExpenseResult =
  | { ok: true; id: string; month: string }
  | { ok: false; error: string };

type Prepared =
  | { ok: false; error: string }
  | {
      ok: true;
      args: {
        p_category_id: string;
        p_description: string;
        p_amount: number;
        p_expense_date: string;
        p_payer_type: "member" | "fund";
        p_paid_by?: string;
        p_method:
          | "equal"
          | "fixed_amount"
          | "percentage"
          | "meal_pool"
          | "period_equal";
        p_shares: { member_id: string; amount: number; weight: number }[];
        p_reference: string;
        p_notes: string;
      };
      householdId: string;
      month: string;
      shoppingItemIds: string[];
    };

/**
 * Checks everything the form sent against the household's real categories and
 * residents, and computes the shares with the accounting engine. The database
 * checks it all again (RLS, period lock, shares add up).
 */
async function prepare(input: unknown): Promise<Prepared> {
  const parsed = expenseSchema.safeParse(input);
  if (!parsed.success)
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Please check the form.",
    };
  const v = parsed.data;

  const amount = parseTaka(v.amount);
  if (!amount.ok) return { ok: false, error: amount.error };
  if (amount.poisha === 0)
    return { ok: false, error: "The amount can't be zero." };
  if (v.date > todayInDhaka())
    return { ok: false, error: "Expenses can't be dated in the future." };

  const { categories, residents, usesFund } = await getExpenseFormData(
    v.householdId,
  );
  const category = categories.find((c) => c.id === v.categoryId);
  if (!category) return { ok: false, error: "Please choose a category." };

  const allowed: Record<typeof v.kind, boolean> = {
    groceries: category.inMealPool && v.split.method === "meal_pool",
    electricity:
      category.kind === "electricity" && v.split.method === "period_equal",
    other:
      (category.kind === "other" || category.kind === "grocery") &&
      (v.split.method === "equal" ||
        v.split.method === "percentage" ||
        v.split.method === "fixed_amount" ||
        (v.split.method === "meal_pool" && category.inMealPool)),
  };
  if (!allowed[v.kind])
    return { ok: false, error: "That category and split don't go together." };

  if (v.payer === "fund" && !usesFund)
    return { ok: false, error: "This household doesn't use a fund." };
  if (v.payer !== "fund" && !residents.some((r) => r.id === v.payer)) {
    return { ok: false, error: "Please choose who paid." };
  }

  const shares = computeShares(amount.poisha, v.split, residents);
  if (!shares.ok) return shares;

  return {
    ok: true,
    householdId: v.householdId,
    month: v.date.slice(0, 7),
    shoppingItemIds: v.shoppingItemIds,
    args: {
      p_category_id: category.id,
      p_description:
        v.description || DEFAULT_DESCRIPTION[v.kind] || category.name,
      p_amount: amount.poisha,
      p_expense_date: v.date,
      p_payer_type: v.payer === "fund" ? "fund" : "member",
      p_paid_by: v.payer === "fund" ? undefined : v.payer,
      p_method: v.split.method,
      p_shares: shares.shares.map((s) => ({
        member_id: s.memberId,
        amount: s.amount,
        weight: s.weight,
      })),
      p_reference: v.reference,
      p_notes: v.notes,
    },
  };
}

export async function createExpense(input: unknown): Promise<ExpenseResult> {
  await getCurrentUser();
  const prepared = await prepare(input);
  if (!prepared.ok) return prepared;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("create_expense", {
    p_household_id: prepared.householdId,
    ...prepared.args,
  });
  if (error) return { ok: false, error: friendlyError(error) };
  if (prepared.shoppingItemIds.length > 0) {
    await supabase.rpc("mark_shopping_bought", {
      p_household_id: prepared.householdId,
      p_item_ids: prepared.shoppingItemIds,
      p_expense_id: data,
    });
    revalidatePath("/shopping");
  }
  revalidatePath("/expenses");
  return { ok: true, id: data, month: prepared.month };
}

export async function updateExpense(
  id: string,
  input: unknown,
): Promise<ExpenseResult> {
  await getCurrentUser();
  const prepared = await prepare(input);
  if (!prepared.ok) return prepared;
  const supabase = await createClient();
  const { error } = await supabase.rpc("update_expense", {
    p_expense_id: id,
    ...prepared.args,
  });
  if (error) return { ok: false, error: friendlyError(error) };
  revalidatePath("/expenses");
  return { ok: true, id, month: prepared.month };
}

export type VoidState = { error?: string };

export async function voidExpense(
  _prev: VoidState,
  formData: FormData,
): Promise<VoidState> {
  await getCurrentUser();
  const id = String(formData.get("expenseId") ?? "");
  const reason = String(formData.get("reason") ?? "").trim();
  if (!reason) return { error: "Please say why it is being voided." };
  if (reason.length > 200)
    return { error: "Keep the reason under 200 characters." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("void_expense", {
    p_expense_id: id,
    p_reason: reason,
  });
  if (error) return { error: friendlyError(error) };
  revalidatePath("/expenses");
  revalidatePath(`/expenses/${id}`);
  return {};
}
