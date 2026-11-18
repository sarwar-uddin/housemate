import type { Origin } from "./types";

/**
 * Where a balance came from, month by month (accounting model §7).
 *
 * Money paid in pays off the OLDEST debt first (decision Q-10). A balance never
 * holds debt and credit at the same time: origins all share one sign.
 *
 * `origins` is the breakdown so far; `delta` is money added (credits, positive)
 * or charged (obligations, negative); `month` is this month ("YYYY-MM-01").
 * The statement calls it twice: credits first, then charges.
 */
export function ageBalance(
  origins: readonly Origin[],
  delta: number,
  month: string,
): Origin[] {
  const sorted = origins
    .filter((o) => o.amount !== 0)
    .sort((a, b) => a.month.localeCompare(b.month));
  let remaining = delta;
  const out: Origin[] = [];

  for (const origin of sorted) {
    const opposite =
      remaining !== 0 && Math.sign(origin.amount) === -Math.sign(remaining);
    if (!opposite) {
      out.push({ ...origin });
      continue;
    }
    const take = Math.min(Math.abs(origin.amount), Math.abs(remaining));
    const left = origin.amount + Math.sign(remaining) * take; // moves toward zero
    remaining -= Math.sign(remaining) * take;
    if (left !== 0) out.push({ month: origin.month, amount: left });
  }

  if (remaining !== 0) {
    const same = out.find((o) => o.month === month);
    if (same) same.amount += remaining;
    else out.push({ month, amount: remaining });
  }
  return out
    .filter((o) => o.amount !== 0)
    .sort((a, b) => a.month.localeCompare(b.month));
}

export function previousMonth(month: string): string {
  const y = Number(month.slice(0, 4));
  const m = Number(month.slice(5, 7));
  return m === 1
    ? `${y - 1}-12-01`
    : `${y}-${String(m - 1).padStart(2, "0")}-01`;
}
