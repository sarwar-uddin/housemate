"use server";

import { todayInDhaka } from "@/domain/dates";
import { friendlyError } from "@/lib/errors";
import { createClient } from "@/lib/supabase/server";
import { getCurrentUser } from "@/modules/auth/session";
import { clearMealsSchema, saveMealsSchema } from "./schemas";

export type SaveResult = { ok: true } | { ok: false; error: string };

const notFuture = (date: string) => date <= todayInDhaka();

export async function saveMeals(input: unknown): Promise<SaveResult> {
  await getCurrentUser();
  const parsed = saveMealsSchema.safeParse(input);
  if (!parsed.success)
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid meals",
    };
  if (!notFuture(parsed.data.date))
    return { ok: false, error: "Meals can't be logged for future days." };

  const supabase = await createClient();
  const { error } = await supabase.rpc("set_meal_entry", {
    p_household_id: parsed.data.householdId,
    p_member_id: parsed.data.memberId,
    p_date: parsed.data.date,
    p_personal: parsed.data.personal,
    p_guests: parsed.data.guests,
  });
  return error ? { ok: false, error: friendlyError(error) } : { ok: true };
}

export async function clearMeals(input: unknown): Promise<SaveResult> {
  await getCurrentUser();
  const parsed = clearMealsSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Invalid request" };
  const supabase = await createClient();
  const { error } = await supabase.rpc("clear_meal_entry", {
    p_member_id: parsed.data.memberId,
    p_date: parsed.data.date,
  });
  return error ? { ok: false, error: friendlyError(error) } : { ok: true };
}
