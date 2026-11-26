import { Suspense } from "react";
import { RankedBars } from "@/components/charts/ranked-bars";
import { monthLabel } from "@/domain/dates";
import { groupSpending, percent } from "@/domain/insights";
import { formatTaka } from "@/domain/money";
import { getSpendingRows } from "../queries";

/** "Where the money went": this month's spending by category, ranked. */
export function SpendingCard(props: { householdId: string; month: string }) {
  return (
    <section
      aria-labelledby="where-money-went"
      className="flex flex-col gap-3 rounded-xl border p-4"
    >
      <h2 id="where-money-went" className="font-medium">
        Where the money went
      </h2>
      <Suspense
        fallback={<p className="text-sm text-muted-foreground">Loading…</p>}
      >
        <Spending {...props} />
      </Suspense>
    </section>
  );
}

async function Spending({
  householdId,
  month,
}: {
  householdId: string;
  month: string;
}) {
  const { parts, total } = groupSpending(
    await getSpendingRows(householdId, month),
  );
  if (total === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        Nothing spent yet in {monthLabel(month)}.
      </p>
    );
  }
  const largest = parts[0]?.amount ?? 1;
  return (
    <>
      <p className="text-sm text-muted-foreground">
        {formatTaka(total)} spent in {monthLabel(month)} so far
        {parts[0] && `, most of it on ${parts[0].name.toLowerCase()}`}.
      </p>
      <RankedBars
        label={`Spending by category, ${monthLabel(month)}`}
        bars={parts.map((p) => ({
          key: p.name,
          label: p.name,
          figure: `${formatTaka(p.amount)} · ${percent(p.share)}`,
          fraction: p.amount / largest,
        }))}
      />
    </>
  );
}
