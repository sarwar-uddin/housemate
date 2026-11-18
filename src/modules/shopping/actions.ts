"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { friendlyError } from "@/lib/errors";
import { createClient } from "@/lib/supabase/server";
import { requireMembership } from "@/modules/households/queries";
import { kickPush } from "@/modules/push/kick";

export type Result = { ok: true } | { ok: false; error: string };
const refresh = () => {
  revalidatePath("/shopping");
  revalidatePath("/");
};

const addSchema = z.object({
  name: z.string().trim().min(1, "What needs buying?").max(120),
  quantity: z.string().trim().max(40).default(""),
  assignedTo: z.union([z.uuid(), z.literal("")]).default(""),
});

export async function addItem(input: unknown): Promise<Result> {
  const me = await requireMembership();
  const parsed = addSchema.safeParse(input);
  if (!parsed.success)
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Please check the item.",
    };
  const supabase = await createClient();
  const { error } = await supabase.rpc("add_shopping_item", {
    p_household_id: me.householdId,
    p_name: parsed.data.name,
    p_quantity: parsed.data.quantity || undefined,
    p_assigned_to: parsed.data.assignedTo || undefined,
  });
  if (error) return { ok: false, error: friendlyError(error) };
  refresh();
  kickPush();
  return { ok: true };
}

export async function assignItem(
  itemId: string,
  memberId: string | null,
): Promise<Result> {
  await requireMembership();
  if (
    !z.uuid().safeParse(itemId).success ||
    (memberId && !z.uuid().safeParse(memberId).success)
  ) {
    return { ok: false, error: "Invalid request." };
  }
  const supabase = await createClient();
  const { error } = await supabase.rpc("assign_shopping_item", {
    p_item_id: itemId,
    // null = anyone (the generated type can't express a nullable argument)
    p_assigned_to: memberId as string,
  });
  if (error) return { ok: false, error: friendlyError(error) };
  refresh();
  kickPush();
  return { ok: true };
}

export async function markBought(
  itemIds: string[],
  expenseId?: string,
): Promise<Result> {
  const me = await requireMembership();
  if (!z.array(z.uuid()).min(1).safeParse(itemIds).success)
    return { ok: false, error: "Choose what you bought." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("mark_shopping_bought", {
    p_household_id: me.householdId,
    p_item_ids: itemIds,
    p_expense_id: expenseId,
  });
  if (error) return { ok: false, error: friendlyError(error) };
  refresh();
  return { ok: true };
}

export async function removeItem(itemId: string): Promise<Result> {
  await requireMembership();
  if (!z.uuid().safeParse(itemId).success)
    return { ok: false, error: "Invalid request." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("remove_shopping_item", {
    p_item_id: itemId,
  });
  if (error) return { ok: false, error: friendlyError(error) };
  refresh();
  return { ok: true };
}
