import { z } from "zod";
import { isValidDate } from "@/domain/dates";

export const expenseKinds = ["groceries", "electricity", "other"] as const;
export type ExpenseKind = (typeof expenseKinds)[number];

const split = z.discriminatedUnion("method", [
  z.object({ method: z.literal("meal_pool") }),
  z.object({ method: z.literal("period_equal") }),
  z.object({ method: z.literal("equal"), memberIds: z.array(z.uuid()) }),
  z.object({
    method: z.literal("percentage"),
    percents: z.record(z.uuid(), z.string().max(10)),
  }),
  z.object({
    method: z.literal("fixed_amount"),
    amounts: z.record(z.uuid(), z.string().max(20)),
  }),
]);

export const expenseSchema = z.object({
  householdId: z.uuid(),
  kind: z.enum(expenseKinds),
  categoryId: z.uuid(),
  description: z
    .string()
    .trim()
    .max(200, "Keep the description under 200 characters."),
  amount: z.string().max(30),
  date: z.string().refine(isValidDate, "Please choose a date."),
  /** "fund" or a member id */
  payer: z.union([z.literal("fund"), z.uuid()]),
  split,
  reference: z.string().trim().max(100).default(""),
  notes: z.string().trim().max(500).default(""),
  /** to-buy list items this purchase covers (marked bought and linked) */
  shoppingItemIds: z.array(z.uuid()).max(50).default([]),
});

export type ExpenseFormValues = z.input<typeof expenseSchema>;

export const DEFAULT_DESCRIPTION: Record<ExpenseKind, string> = {
  groceries: "Groceries",
  electricity: "Electricity recharge",
  other: "",
};
