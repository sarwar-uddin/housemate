"use server";

import { getCurrentUser } from "@/modules/auth/session";
import { applyMealClear, applyMealSave, type SaveResult } from "./save";

export type { SaveResult };

export async function saveMeals(input: unknown): Promise<SaveResult> {
  await getCurrentUser();
  return applyMealSave(input);
}

export async function clearMeals(input: unknown): Promise<SaveResult> {
  await getCurrentUser();
  return applyMealClear(input);
}
