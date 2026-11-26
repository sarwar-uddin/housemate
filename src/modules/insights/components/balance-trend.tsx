import { LineChart } from "@/components/charts/line-chart";
import { monthLabel } from "@/domain/dates";
import { balanceTrendSentence, shortMonth } from "@/domain/insights";
import { formatTaka } from "@/domain/money";
import { balanceSentence } from "@/modules/accounting/explain";
import type { MonthEntry } from "@/modules/accounting/queries";
import { balancePoints } from "../series";

const endLabel = (v: number) =>
  v === 0 ? "Settled" : v < 0 ? `−${formatTaka(-v)}` : `+${formatTaka(v)}`;

/** "Your balance over time": my closing balance month by month. */
export function BalanceTrend({
  history,
  memberId,
}: {
  history: readonly MonthEntry[];
  memberId: string;
}) {
  const points = balancePoints(history, memberId);
  return (
    <section
      aria-labelledby="balance-trend"
      className="flex flex-col gap-2 rounded-xl border p-4"
    >
      <h2 id="balance-trend" className="font-medium">
        Your balance over time
      </h2>
      {points.length < 2 ? (
        <p className="text-sm text-muted-foreground">
          The chart starts once you have two months here.
          {points[0] && ` ${balanceTrendSentence(points)}`}
        </p>
      ) : (
        <>
          <LineChart
            summary={balanceTrendSentence(points)}
            tableCaption="Your balance at the end of each month"
            points={points.map((p) => ({
              label: shortMonth(p.month),
              value: p.value,
              end: endLabel(p.value),
              tip: `${monthLabel(p.month)} · ${balanceSentence(p.value)}`,
            }))}
          />
          <p className="text-xs text-muted-foreground">
            Above the line you're owed money, below it you owe.
          </p>
        </>
      )}
    </section>
  );
}
