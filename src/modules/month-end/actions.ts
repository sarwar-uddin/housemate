"use server";

import { createHash } from "node:crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { ENGINE_VERSION } from "@/domain/accounting";
import { addMonths, isValidDate, todayInDhaka } from "@/domain/dates";
import { suggestSettlements } from "@/domain/settlements";
import { friendlyError } from "@/lib/errors";
import { createClient } from "@/lib/supabase/server";
import { loadHistory } from "@/modules/accounting/queries";
import { getCurrentUser } from "@/modules/auth/session";
import { householdStartedOn } from "@/modules/meals/queries";
import { kickPush } from "@/modules/push/kick";

export type Result = { ok: true } | { ok: false; error: string };

const monthSchema = z
  .string()
  .refine((m) => isValidDate(m) && m.endsWith("-01"), "Not a month");
const refresh = () => {
  revalidatePath("/money");
  revalidatePath("/money/close");
};

export async function setReview(
  householdId: string,
  month: string,
  review: boolean,
): Promise<Result> {
  await getCurrentUser();
  if (
    !z.uuid().safeParse(householdId).success ||
    !monthSchema.safeParse(month).success
  ) {
    return { ok: false, error: "Invalid request." };
  }
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_period_review", {
    p_household_id: householdId,
    p_month: month,
    p_review: review,
  });
  if (error) return { ok: false, error: friendlyError(error) };
  refresh();
  kickPush();
  return { ok: true };
}

/**
 * Computes the month's statement in "final" mode and saves it as the permanent
 * snapshot, in one database transaction that refuses if anything changed since
 * the numbers were read (the period's revision).
 */
export async function finalizeMonth(
  householdId: string,
  month: string,
): Promise<Result> {
  await getCurrentUser();
  if (
    !z.uuid().safeParse(householdId).success ||
    !monthSchema.safeParse(month).success
  ) {
    return { ok: false, error: "Invalid request." };
  }
  const history = await loadHistory(householdId, month, "final");
  const entry = history.at(-1);
  if (!entry || entry.month !== month)
    return { ok: false, error: "Nothing to finalize for that month." };
  if (!entry.result.ok) {
    return {
      ok: false,
      error:
        entry.result.issues[0]?.message ??
        "This month has problems to fix first.",
    };
  }
  const s = entry.result.statement;

  const supabase = await createClient();
  const household = await supabase
    .from("households")
    .select("uses_fund")
    .eq("id", householdId)
    .single();
  if (household.error)
    return { ok: false, error: friendlyError(household.error) };
  const suggestions = suggestSettlements(
    s.lines.map((l, i) => ({
      memberId: l.memberId,
      closing: l.closing,
      sortOrder: i,
    })),
    { usesFund: household.data.uses_fund },
  );

  const statement = {
    engine_version: ENGINE_VERSION,
    inputs_digest: createHash("sha256")
      .update(JSON.stringify(entry.inputs))
      .digest("hex"),
    total_expenses: s.totals.expenses,
    meal_pool: s.totals.mealPool,
    meal_units: s.totals.mealUnits,
    electricity_total: s.totals.electricity,
    fund_cash_opening: s.fund.opening,
    fund_cash_closing: s.fund.closing,
    unpaid_bills: s.unpaidBills,
    lines: s.lines.map((l) => ({
      member_id: l.memberId,
      opening: l.opening,
      fixed_share: l.fixedShare,
      electricity_share: l.electricityShare,
      meal_units: l.mealUnits,
      meal_share: l.mealShare,
      other_share: l.otherShare,
      paid_expenses: l.paidExpenses,
      contributions: l.contributions,
      settlements_sent: l.settlementsSent,
      settlements_received: l.settlementsReceived,
      payouts_received: l.payoutsReceived,
      closing: l.closing,
    })),
    origins: s.lines.flatMap((l) =>
      l.origins.map((o) => ({
        member_id: l.memberId,
        origin_month: o.month,
        amount: o.amount,
      })),
    ),
    suggestions: suggestions.map((t, i) => ({
      seq: i + 1,
      from_member_id: t.from,
      to_member_id: t.to,
      amount: t.amount,
    })),
  };

  const { error } = await supabase.rpc("finalize_period", {
    p_household_id: householdId,
    p_month: month,
    p_revision: entry.revision,
    p_statement: statement,
  });
  if (error) return { ok: false, error: friendlyError(error) };
  refresh();
  kickPush();
  return { ok: true };
}

export async function reopenMonth(
  householdId: string,
  month: string,
  reason: string,
): Promise<Result> {
  await getCurrentUser();
  if (
    !z.uuid().safeParse(householdId).success ||
    !monthSchema.safeParse(month).success
  ) {
    return { ok: false, error: "Invalid request." };
  }
  if (!reason.trim())
    return { ok: false, error: "Please say why the month is being reopened." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("reopen_period", {
    p_household_id: householdId,
    p_month: month,
    p_reason: reason.trim(),
  });
  if (error) return { ok: false, error: friendlyError(error) };
  refresh();
  kickPush();
  return { ok: true };
}

/** Q-8: mark one resident's unrecorded days in the month as "no meals". */
export async function fillMissingMeals(
  householdId: string,
  memberId: string,
  month: string,
): Promise<Result> {
  await getCurrentUser();
  if (
    !z.uuid().safeParse(householdId).success ||
    !z.uuid().safeParse(memberId).success ||
    !monthSchema.safeParse(month).success
  ) {
    return { ok: false, error: "Invalid request." };
  }
  const started = await householdStartedOn(householdId);
  const today = todayInDhaka();
  const lastDay = addMonths(month, 1);
  const from = started > month ? started : month;
  const endOfMonth = new Date(
    Date.UTC(Number(lastDay.slice(0, 4)), Number(lastDay.slice(5, 7)) - 1, 0),
  )
    .toISOString()
    .slice(0, 10);
  // dates as text (YYYY-MM-DD) compare correctly; Math.min would not
  // biome-ignore lint/complexity/useMathMinMax: strings, not numbers
  const to = endOfMonth < today ? endOfMonth : today;
  if (from > to) return { ok: true };
  const supabase = await createClient();
  const { error } = await supabase.rpc("fill_missing_meals", {
    p_household_id: householdId,
    p_member_id: memberId,
    p_from: from,
    p_to: to,
  });
  if (error) return { ok: false, error: friendlyError(error) };
  refresh();
  revalidatePath("/meals");
  return { ok: true };
}
