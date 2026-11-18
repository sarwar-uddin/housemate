import "server-only";
import { todayInDhaka } from "@/domain/dates";
import { friendlyError } from "@/lib/errors";
import { createClient } from "@/lib/supabase/server";
import { clearMealsSchema, saveMealsSchema } from "./schemas";

export type SaveResult = { ok: true } | { ok: false; error: string };

/** Save one person's meals for one day (as the signed-in user, through RLS). */
export async function applyMealSave(input: unknown): Promise<SaveResult> {
  const parsed = saveMealsSchema.safeParse(input);
  if (!parsed.success)
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid meals",
    };
  if (parsed.data.date > todayInDhaka())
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

export async function applyMealClear(input: unknown): Promise<SaveResult> {
  const parsed = clearMealsSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Invalid request" };
  const supabase = await createClient();
  const { error } = await supabase.rpc("clear_meal_entry", {
    p_member_id: parsed.data.memberId,
    p_date: parsed.data.date,
  });
  return error ? { ok: false, error: friendlyError(error) } : { ok: true };
}
