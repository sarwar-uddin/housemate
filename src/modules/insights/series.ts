import type { MonthPoint } from "@/domain/insights";
import type { MonthEntry } from "@/modules/accounting/queries";

/** My closing balance for each month that could be worked out. */
export function balancePoints(
  history: readonly Pick<MonthEntry, "month" | "result">[],
  memberId: string,
): MonthPoint[] {
  const out: MonthPoint[] = [];
  for (const h of history) {
    if (!h.result.ok) continue;
    const line = h.result.statement.lines.find((l) => l.memberId === memberId);
    if (line) out.push({ month: h.month, value: line.closing });
  }
  return out;
}

/** The household's cost per meal for each month that had meals. */
export function mealRatePoints(
  history: readonly Pick<MonthEntry, "month" | "result">[],
): MonthPoint[] {
  const out: MonthPoint[] = [];
  for (const h of history) {
    if (!h.result.ok) continue;
    const rate = h.result.statement.totals.costPerMeal;
    if (rate !== null && rate > 0) out.push({ month: h.month, value: rate });
  }
  return out;
}
