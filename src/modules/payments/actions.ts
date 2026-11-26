"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { isValidDate, todayInDhaka } from "@/domain/dates";
import { parseTaka } from "@/domain/money";
import { friendlyError } from "@/lib/errors";
import { createClient } from "@/lib/supabase/server";
import { getCurrentUser } from "@/modules/auth/session";
import { kickPush } from "@/modules/push/kick";

export type Result = { ok: true } | { ok: false; error: string };

const paymentSchema = z.object({
  householdId: z.uuid(),
  kind: z.enum(["contribution", "settlement", "fund_payout"]),
  from: z.uuid().nullable(),
  to: z.uuid().nullable(),
  amount: z.string().max(30),
  paidOn: z.string().refine(isValidDate, "Choose the date."),
  method: z.enum(["cash", "bkash", "nagad", "bank", "other"]),
  reference: z.string().trim().max(100).default(""),
  description: z.string().trim().max(200).default(""),
});

const refresh = () => {
  revalidatePath("/money");
  revalidatePath("/money/payments");
};

export async function recordPayment(input: unknown): Promise<Result> {
  await getCurrentUser();
  const parsed = paymentSchema.safeParse(input);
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
  if (v.paidOn > todayInDhaka())
    return { ok: false, error: "The date can't be in the future." };
  if (v.kind === "settlement" && (!v.from || !v.to))
    return { ok: false, error: "Choose who paid whom." };
  if (v.kind === "settlement" && v.from === v.to)
    return { ok: false, error: "Nobody can pay themselves." };

  const supabase = await createClient();
  const { error } = await supabase.rpc("record_payment", {
    p_household_id: v.householdId,
    p_kind: v.kind,
    p_amount: amount.poisha,
    p_paid_on: v.paidOn,
    p_method: v.method,
    p_from: v.kind === "fund_payout" ? undefined : (v.from ?? undefined),
    p_to: v.kind === "contribution" ? undefined : (v.to ?? undefined),
    p_reference: v.reference,
    p_description: v.description,
  });
  if (error) return { ok: false, error: friendlyError(error) };
  refresh();
  kickPush();
  return { ok: true };
}

export type DecideState = { error?: string };

export async function decidePayment(
  _prev: DecideState,
  formData: FormData,
): Promise<DecideState> {
  await getCurrentUser();
  const id = z.uuid().safeParse(formData.get("paymentId"));
  if (!id.success) return { error: "Invalid payment." };
  const confirm = formData.get("decision") === "confirm";
  const reason = String(formData.get("reason") ?? "").trim();
  if (!confirm && !reason)
    return { error: "Please say why you are rejecting it." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("decide_payment", {
    p_payment_id: id.data,
    p_confirm: confirm,
    p_reason: reason || undefined,
  });
  if (error) return { error: friendlyError(error) };
  refresh();
  kickPush();
  return {};
}

export async function reversePayment(
  _prev: DecideState,
  formData: FormData,
): Promise<DecideState> {
  await getCurrentUser();
  const id = z.uuid().safeParse(formData.get("paymentId"));
  const reason = String(formData.get("reason") ?? "").trim();
  if (!id.success) return { error: "Invalid payment." };
  if (!reason) return { error: "Please say why you're undoing it." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("reverse_payment", {
    p_payment_id: id.data,
    p_reason: reason,
  });
  if (error) {
    if (error.code === "23505")
      return { error: "This payment has already been undone." };
    return { error: friendlyError(error) };
  }
  refresh();
  kickPush();
  return {};
}

const fixSchema = z.object({
  paymentId: z.uuid(),
  amount: z.string().max(30),
  paidOn: z.string().refine(isValidDate, "Choose the date."),
  method: z.enum(["cash", "bkash", "nagad", "bank", "other"]),
  reference: z.string().trim().max(100).default(""),
  description: z.string().trim().max(200).default(""),
});

/**
 * Fix a payment's date, amount or details. A payment still waiting to be
 * confirmed is edited in place; a confirmed one is undone and recorded again
 * correctly, in one step (correct_payment).
 */
export async function fixPayment(
  input: unknown,
  mode: "edit" | "correct",
): Promise<Result> {
  await getCurrentUser();
  const parsed = fixSchema.safeParse(input);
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
  if (v.paidOn > todayInDhaka())
    return { ok: false, error: "The date can't be in the future." };
  const args = {
    p_payment_id: v.paymentId,
    p_amount: amount.poisha,
    p_paid_on: v.paidOn,
    p_method: v.method,
    p_reference: v.reference,
    p_description: v.description,
  };
  const supabase = await createClient();
  const { error } =
    mode === "edit"
      ? await supabase.rpc("edit_payment", args)
      : await supabase.rpc("correct_payment", args);
  if (error) {
    if (error.code === "23505")
      return { ok: false, error: "This payment has already been undone." };
    return { ok: false, error: friendlyError(error) };
  }
  refresh();
  kickPush();
  return { ok: true };
}

const depositsSchema = z.object({
  householdId: z.uuid(),
  month: z.string().refine((m) => isValidDate(m) && m.endsWith("-01")),
  amounts: z.record(z.uuid(), z.string().max(20)),
});

export async function setDeposits(input: unknown): Promise<Result> {
  await getCurrentUser();
  const parsed = depositsSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Please check the amounts." };
  const targets = [];
  for (const [memberId, text] of Object.entries(parsed.data.amounts)) {
    const a = parseTaka(text.trim() === "" ? "0" : text);
    if (!a.ok) return { ok: false, error: a.error };
    targets.push({ member_id: memberId, amount: a.poisha });
  }
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_deposit_targets", {
    p_household_id: parsed.data.householdId,
    p_month: parsed.data.month,
    p_targets: targets,
  });
  if (error) return { ok: false, error: friendlyError(error) };
  revalidatePath("/money");
  return { ok: true };
}
