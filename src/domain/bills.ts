// Recurring bills (accounting model §5.1): which split rule applies to a month,
// and the shares for the actual amount that month.

import { splitEqual, splitPercentage } from "./allocate";

export type BillRule = {
  effectiveFrom: string; // "YYYY-MM-01"
  method: "equal" | "percentage" | "fixed_amount";
  /** amount (poisha) for fixed_amount; basisPoints for percentage */
  shares: {
    memberId: string;
    amount?: number | null;
    basisPoints?: number | null;
  }[];
};

export type BillShare = { memberId: string; amount: number; weight: number };

/** The rule in force for `month`: the latest one starting on or before it. */
export function ruleFor<R extends Pick<BillRule, "effectiveFrom">>(
  rules: readonly R[],
  month: string,
): R | null {
  return (
    [...rules]
      .filter((r) => r.effectiveFrom <= month)
      .sort((a, b) => b.effectiveFrom.localeCompare(a.effectiveFrom))[0] ?? null
  );
}

/**
 * Shares for one month's bill. Fixed amounts only fit the amount they were
 * written for: if the bill came in different, it needs an admin to re-split it
 * (decision Q-5), so no shares are produced and the bill is flagged.
 */
export function billShares(
  actual: number,
  expected: number,
  rule: BillRule,
  residents: readonly { id: string; sortOrder: number }[],
): { needsAllocation: boolean; shares: BillShare[] } {
  const order = new Map(residents.map((r) => [r.id, r.sortOrder]));
  const ordered = [...rule.shares].sort(
    (a, b) => (order.get(a.memberId) ?? 0) - (order.get(b.memberId) ?? 0),
  );

  if (rule.method === "equal") {
    const people = [...residents].sort((a, b) => a.sortOrder - b.sortOrder);
    const split = splitEqual(
      actual,
      people.map((p) => ({ key: p.id, order: p.sortOrder })),
    );
    return {
      needsAllocation: false,
      shares: people.map((p) => ({
        memberId: p.id,
        amount: split.get(p.id) ?? 0,
        weight: 1,
      })),
    };
  }

  if (rule.method === "percentage") {
    const rows = ordered.map((s, i) => ({
      key: s.memberId,
      order: order.get(s.memberId) ?? 1000 + i,
      basisPoints: s.basisPoints ?? 0,
    }));
    const split = splitPercentage(actual, rows);
    return {
      needsAllocation: false,
      shares: rows.map((r) => ({
        memberId: r.key,
        amount: split.get(r.key) ?? 0,
        weight: r.basisPoints,
      })),
    };
  }

  if (actual !== expected) return { needsAllocation: true, shares: [] };
  return {
    needsAllocation: false,
    shares: ordered.map((s) => ({
      memberId: s.memberId,
      amount: s.amount ?? 0,
      weight: s.amount ?? 0,
    })),
  };
}
