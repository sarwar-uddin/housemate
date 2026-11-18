// Builders for engine tests. Amounts in the helpers are TAKA for readability
// and converted to poisha here, so tests read like the accounting doc.

import { daysInMonth } from "../dates";
import type {
  CategoryKind,
  ExpenseInput,
  MealEntryInput,
  MemberId,
  Payer,
  PaymentInput,
  PeriodInputs,
  PeriodMember,
} from "./types";

export const tk = (taka: number) => Math.round(taka * 100);

export const NOV = "2026-11-01";

export function members(...names: string[]): PeriodMember[] {
  return names.map((name, i) => ({
    id: name,
    name,
    sortOrder: i,
    participates: true,
    weight: 1,
  }));
}

let seq = 0;
const nextId = (prefix: string) => `${prefix}${++seq}`;

export const paidBy = (memberId: MemberId): Payer => ({
  type: "member",
  memberId,
});
export const fund: Payer = { type: "fund" };
export const unpaid: Payer = { type: "unpaid" };

type Common = { payer: Payer; description?: string; id?: string };

export function fixedBill(
  amount: number,
  shares: Record<MemberId, number>,
  { payer, description = "Rent", id = nextId("e") }: Common,
): ExpenseInput {
  return {
    id,
    description,
    categoryKind: "fixed",
    method: "fixed_amount",
    amount: tk(amount),
    payer,
    allocations: Object.entries(shares).map(([memberId, v]) => ({
      memberId,
      amount: tk(v),
    })),
    needsAllocation: false,
    voided: false,
  };
}

export function sharedExpense(
  amount: number,
  shares: Record<MemberId, number>,
  {
    payer,
    description = "Cleaning",
    id = nextId("e"),
    kind = "other",
    method = "equal",
  }: Common & {
    kind?: CategoryKind;
    method?: "equal" | "percentage" | "fixed_amount";
  },
): ExpenseInput {
  return {
    id,
    description,
    categoryKind: kind,
    method,
    amount: tk(amount),
    payer,
    allocations: Object.entries(shares).map(([memberId, v]) => ({
      memberId,
      amount: tk(v),
    })),
    needsAllocation: false,
    voided: false,
  };
}

export function groceries(
  amount: number,
  { payer, description = "Bazar", id = nextId("g") }: Common,
): ExpenseInput {
  return {
    id,
    description,
    categoryKind: "grocery",
    method: "meal_pool",
    amount: tk(amount),
    payer,
    allocations: [],
    needsAllocation: false,
    voided: false,
  };
}

export function recharge(
  amount: number,
  { payer, id = nextId("r") }: Common,
): ExpenseInput {
  return {
    id,
    description: "Electricity recharge",
    categoryKind: "electricity",
    method: "period_equal",
    amount: tk(amount),
    payer,
    allocations: [],
    needsAllocation: false,
    voided: false,
  };
}

export function payment(
  kind: PaymentInput["kind"],
  from: MemberId | null,
  to: MemberId | null,
  amount: number,
  status: PaymentInput["status"] = "confirmed",
  id = nextId("p"),
): PaymentInput {
  return { id, kind, from, to, amount: tk(amount), status };
}

/**
 * Spreads `total` meals for each person over every day of the month, so no
 * day is missing (recorded zeros where needed).
 */
export function mealsFor(
  month: string,
  totals: Record<MemberId, number>,
): MealEntryInput[] {
  const days = daysInMonth(month);
  return Object.entries(totals).flatMap(([memberId, total]) =>
    days.map((date, i) => {
      const base = Math.floor(total / days.length);
      const extra = i < total % days.length ? 1 : 0;
      return { memberId, date, personal: base + extra, guests: 0 };
    }),
  );
}

export function inputs(
  partial: Partial<PeriodInputs> & Pick<PeriodInputs, "members">,
): PeriodInputs {
  return {
    month: NOV,
    opening: [],
    fundCashOpening: 0,
    expenses: [],
    meals: mealsFor(
      partial.month ?? NOV,
      Object.fromEntries(partial.members.map((m) => [m.id, 0])),
    ),
    payments: [],
    ...partial,
  };
}
