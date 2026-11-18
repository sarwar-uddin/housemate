import { z } from "zod";
import { isValidDate } from "@/domain/dates";

const firstOfMonth = z
  .string()
  .refine((d) => isValidDate(d) && d.endsWith("-01"), "Choose a month.");

export const billSchema = z.object({
  householdId: z.uuid(),
  billId: z.uuid().nullable(),
  categoryId: z.uuid(),
  name: z.string().trim().min(1, "Give the bill a name.").max(60),
  expected: z.string().max(30),
  dueDay: z.coerce
    .number()
    .int()
    .min(1, "Due day is 1–28.")
    .max(28, "Due day is 1–28."),
  active: z.boolean(),
  method: z.enum(["equal", "percentage", "fixed_amount"]),
  effectiveFrom: firstOfMonth,
  percents: z.record(z.uuid(), z.string().max(10)).default({}),
  amounts: z.record(z.uuid(), z.string().max(20)).default({}),
  notes: z.string().trim().max(500).default(""),
});

export const recordSchema = z.object({
  householdId: z.uuid(),
  billId: z.uuid(),
  amount: z.string().max(30),
  paidOn: z.string().refine(isValidDate, "Choose the date it was paid."),
  forMonth: firstOfMonth.nullable(),
  payer: z.union([z.literal("fund"), z.uuid()]),
  reference: z.string().trim().max(100).default(""),
});

export const resplitSchema = z.object({
  expenseId: z.uuid(),
  amounts: z.record(z.uuid(), z.string().max(20)),
});
