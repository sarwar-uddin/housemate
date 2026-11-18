import { z } from "zod";
import { isValidDate } from "@/domain/dates";

export const dateSchema = z.string().refine(isValidDate, "Not a valid date");

export const saveMealsSchema = z.object({
  householdId: z.uuid(),
  memberId: z.uuid(),
  date: dateSchema,
  personal: z.int().min(0).max(20, "At most 20 meals a day"),
  guests: z.int().min(0).max(50, "At most 50 guests a day"),
});

export const clearMealsSchema = z.object({
  memberId: z.uuid(),
  date: dateSchema,
});
