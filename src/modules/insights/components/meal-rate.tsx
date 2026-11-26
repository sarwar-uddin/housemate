import { Suspense } from "react";
import { LineChart } from "@/components/charts/line-chart";
import { monthLabel, monthOf, todayInDhaka } from "@/domain/dates";
import { mealRateSentence, shortMonth } from "@/domain/insights";
import { formatTaka } from "@/domain/money";
import { loadHistory } from "@/modules/accounting/queries";
import { mealRatePoints } from "../series";

/** "Meal rate": the household's cost per meal, month by month. */
export function MealRate({ householdId }: { householdId: string }) {
  return (
    <section
      aria-labelledby="meal-rate"
      className="flex flex-col gap-2 rounded-xl border p-4"
    >
      <h2 id="meal-rate" className="font-medium">
        Cost per meal
      </h2>
      <Suspense
        fallback={<p className="text-sm text-muted-foreground">Loading…</p>}
      >
        <Rate householdId={householdId} />
      </Suspense>
    </section>
  );
}

async function Rate({ householdId }: { householdId: string }) {
  const history = await loadHistory(householdId, monthOf(todayInDhaka()));
  const points = mealRatePoints(history);
  if (points.length < 2) {
    return (
      <p className="text-sm text-muted-foreground">
        {mealRateSentence(points)} The chart starts once there are two months of
        meals.
      </p>
    );
  }
  return (
    <LineChart
      summary={mealRateSentence(points)}
      tableCaption="Cost per meal each month"
      includeZero={false}
      points={points.map((p) => ({
        label: shortMonth(p.month),
        value: p.value,
        end: formatTaka(p.value),
        tip: `${monthLabel(p.month)} · about ${formatTaka(p.value)} a meal`,
      }))}
    />
  );
}
