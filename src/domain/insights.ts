// Data shaping for the charts (where the money went, balance over time, meal
// rate, deposits progress). Pure functions over plain data; amounts are poisha.

import { formatTaka } from "./money";

const MONTHS_SHORT = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

/** "Nov" from "2026-11-01". */
export function shortMonth(month: string): string {
  return MONTHS_SHORT[Number(month.slice(5, 7)) - 1] ?? month;
}

// ── Where the money went ──────────────────────────────────────────────────────

export type SpendingRow = {
  category: string | null;
  amount: number;
  voided: boolean;
};

export type SpendingPart = { name: string; amount: number; share: number };

/**
 * This month's spending grouped by category, largest first. Voided expenses
 * don't count. Past `maxParts`, the smallest categories fold into one
 * "Everything else" row so the list stays readable on a phone.
 */
export function groupSpending(
  rows: readonly SpendingRow[],
  maxParts = 6,
): { parts: SpendingPart[]; total: number } {
  const byName = new Map<string, number>();
  for (const r of rows) {
    if (r.voided || r.amount <= 0) continue;
    const name = r.category?.trim() || "Other";
    byName.set(name, (byName.get(name) ?? 0) + r.amount);
  }
  const total = [...byName.values()].reduce((s, a) => s + a, 0);
  let parts = [...byName.entries()]
    .map(([name, amount]) => ({ name, amount }))
    .sort((a, b) => b.amount - a.amount || a.name.localeCompare(b.name));
  if (parts.length > maxParts) {
    const kept = parts.slice(0, maxParts - 1);
    const rest = parts.slice(maxParts - 1).reduce((s, p) => s + p.amount, 0);
    parts = [...kept, { name: "Everything else", amount: rest }];
  }
  return {
    total,
    parts: parts.map((p) => ({
      ...p,
      share: total > 0 ? p.amount / total : 0,
    })),
  };
}

/** "23%" — never "0%" for a part that exists. */
export function percent(share: number): string {
  if (share <= 0) return "0%";
  const p = Math.round(share * 100);
  return p === 0 ? "<1%" : `${p}%`;
}

// ── Deposits progress ─────────────────────────────────────────────────────────

export type DepositPayment = {
  id: string;
  kind: "contribution" | "settlement" | "fund_payout";
  from: string | null;
  amount: number;
  status: "pending" | "confirmed" | "rejected";
  reversalOf: string | null;
};

export type DepositProgress = {
  memberId: string;
  target: number;
  paid: number;
  remaining: number;
  extra: number;
  /** paid ÷ target, capped at 1 for drawing */
  fill: number;
};

/**
 * Each person's deposit paid against the Manager's target. Only confirmed
 * deposits count, and a deposit that has been undone (a confirmed payment
 * points back at it) doesn't count at all.
 */
export function depositProgress(
  targets: readonly { memberId: string; amount: number }[],
  payments: readonly DepositPayment[],
): DepositProgress[] {
  const undone = new Set(
    payments
      .filter((p) => p.reversalOf && p.status === "confirmed")
      .map((p) => p.reversalOf as string),
  );
  const paidBy = new Map<string, number>();
  for (const p of payments) {
    if (p.kind !== "contribution" || p.status !== "confirmed") continue;
    if (!p.from || undone.has(p.id)) continue;
    paidBy.set(p.from, (paidBy.get(p.from) ?? 0) + p.amount);
  }
  return targets.map((t) => {
    const paid = paidBy.get(t.memberId) ?? 0;
    return {
      memberId: t.memberId,
      target: t.amount,
      paid,
      remaining: Math.max(0, t.amount - paid),
      extra: Math.max(0, paid - t.amount),
      fill: t.amount > 0 ? Math.min(1, paid / t.amount) : paid > 0 ? 1 : 0,
    };
  });
}

// ── Lines over months ─────────────────────────────────────────────────────────

export type MonthPoint = { month: string; value: number };

/**
 * Clean axis ticks covering [min, max] (in poisha). With `includeZero` (a
 * balance, where the zero line means "settled") the range always reaches 0;
 * without it (a rate) the axis hugs the data. Steps are 1, 2 or 5 × 10ⁿ.
 */
export function niceTicks(
  min: number,
  max: number,
  { target = 4, includeZero = true } = {},
): number[] {
  let lo = includeZero ? Math.min(min, max, 0) : Math.min(min, max);
  let hi = includeZero ? Math.max(min, max, 0) : Math.max(min, max);
  if (lo === hi) {
    hi = lo + 100_00; // a flat line still gets a ৳100 band
  }
  const rough = (hi - lo) / Math.max(1, target);
  const pow = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 5, 10].map((m) => m * pow).find((s) => s >= rough) ?? pow;
  lo = Math.floor(lo / step) * step;
  hi = Math.ceil(hi / step) * step;
  const ticks: number[] = [];
  for (let v = lo; v <= hi + step / 2; v += step) ticks.push(Math.round(v));
  return ticks;
}

/** Axis label: in full ("৳2,000") or compact ("৳25K", "−৳1.5K"). */
export function axisTaka(poisha: number, compact: boolean): string {
  if (!compact) return formatTaka(Math.round(poisha / 100) * 100);
  const taka = poisha / 100;
  const k = Math.abs(taka) / 1000;
  const text = `${Number.isInteger(k) ? k : k.toFixed(1)}K`;
  return `${taka < 0 ? "−" : ""}৳${text}`;
}

/** One sentence describing a balance series, for screen readers. */
export function balanceTrendSentence(points: readonly MonthPoint[]): string {
  if (points.length === 0) return "No months yet.";
  const state = (v: number) =>
    v === 0
      ? "settled"
      : v < 0
        ? `owing ${formatTaka(-v)}`
        : `owed ${formatTaka(v)}`;
  const first = points[0] as MonthPoint;
  const last = points.at(-1) as MonthPoint;
  if (points.length === 1)
    return `${shortMonth(last.month)}: ${state(last.value)}.`;
  return `From ${shortMonth(first.month)} to ${shortMonth(last.month)}: ${state(first.value)} at the start, ${state(last.value)} now.`;
}

/** One sentence describing the cost-per-meal series. */
export function mealRateSentence(points: readonly MonthPoint[]): string {
  if (points.length === 0) return "No meal costs yet.";
  const last = points.at(-1) as MonthPoint;
  if (points.length === 1)
    return `A meal cost about ${formatTaka(last.value)} in ${shortMonth(last.month)}.`;
  const values = points.map((p) => p.value);
  const lo = points[values.indexOf(Math.min(...values))] as MonthPoint;
  const hi = points[values.indexOf(Math.max(...values))] as MonthPoint;
  return `A meal costs about ${formatTaka(last.value)} in ${shortMonth(last.month)}. Cheapest ${formatTaka(lo.value)} (${shortMonth(lo.month)}), dearest ${formatTaka(hi.value)} (${shortMonth(hi.month)}).`;
}
