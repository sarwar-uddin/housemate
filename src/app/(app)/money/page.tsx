import { Suspense } from "react";
import { Loading, Page } from "@/components/page";
import { monthLabel, monthOf, todayInDhaka } from "@/domain/dates";
import { formatTaka } from "@/domain/money";
import { cn } from "@/lib/utils";
import {
  balanceSentence,
  entryKey,
  entryLabel,
  issueLine,
} from "@/modules/accounting/explain";
import { loadMonth } from "@/modules/accounting/queries";
import { requireMembership } from "@/modules/households/queries";

export default function MoneyPage() {
  return (
    <Page title="Money">
      <Suspense fallback={<Loading />}>
        <Money />
      </Suspense>
    </Page>
  );
}

async function Money() {
  const me = await requireMembership();
  const month = monthOf(todayInDhaka());
  const result = await loadMonth(me.householdId, month);

  if (!result.ok) {
    return (
      <section
        role="alert"
        className="flex flex-col gap-2 rounded-xl border border-destructive/40 p-4"
      >
        <h2 className="font-medium">The numbers can't be worked out yet</h2>
        <ul className="list-disc pl-5 text-sm">
          {result.issues.map((i) => (
            <li key={`${i.code}-${i.message}`}>
              {issueLine(i, result.memberNames)}
            </li>
          ))}
        </ul>
      </section>
    );
  }

  const { statement: s, issues, memberNames } = result;
  const mine = s.lines.find((l) => l.memberId === me.memberId);
  const others = s.lines.filter(
    (l) =>
      l.memberId !== me.memberId &&
      (l.closing !== 0 || l.obligation !== 0 || l.credits !== 0),
  );
  const names = {
    expenses: result.expenseNames,
    payments: result.paymentNames,
  };
  const warnings = issues.filter((i) => i.severity === "warning");

  return (
    <>
      <p className="text-muted-foreground">
        {monthLabel(month)} so far · final at month end
        {result.openingIsEstimate &&
          " · last month isn't closed yet, so its balances are included as they stand"}
      </p>

      {mine && (
        <section
          aria-label="Your balance"
          className="flex flex-col gap-3 rounded-xl border p-4"
        >
          <p
            className={cn(
              "text-2xl font-semibold",
              mine.closing < 0 && "text-amber-700 dark:text-amber-400",
              mine.closing > 0 && "text-primary",
            )}
          >
            {balanceSentence(mine.closing)}
          </p>
          <ul className="flex flex-col gap-2 text-sm">
            {mine.entries.map((e) => (
              <li key={entryKey(e)} className="flex justify-between gap-3">
                <span className="text-muted-foreground">
                  {entryLabel(e, s, names)}
                </span>
                <span
                  className={cn(
                    "shrink-0 tabular-nums",
                    e.amount > 0 && "text-primary",
                  )}
                >
                  {e.amount > 0 ? "+" : ""}
                  {formatTaka(e.amount)}
                </span>
              </li>
            ))}
            {mine.entries.length === 0 && (
              <li className="text-muted-foreground">Nothing yet this month.</li>
            )}
          </ul>
          <p className="border-t pt-2 text-sm text-muted-foreground">
            Your share {formatTaka(mine.obligation)} · you've put in{" "}
            {formatTaka(mine.credits)}
          </p>
        </section>
      )}

      {others.length > 0 && (
        <section aria-labelledby="everyone" className="flex flex-col gap-2">
          <h2 id="everyone" className="font-medium">
            Everyone else
          </h2>
          <ul className="flex flex-col divide-y rounded-xl border">
            {others.map((l) => (
              <li key={l.memberId} className="flex justify-between gap-3 p-4">
                <span>{memberNames.get(l.memberId)}</span>
                <span
                  className={cn(
                    "tabular-nums",
                    l.closing < 0 && "text-amber-700 dark:text-amber-400",
                  )}
                >
                  {l.closing === 0
                    ? "settled"
                    : l.closing < 0
                      ? `owes ${formatTaka(-l.closing)}`
                      : `owed ${formatTaka(l.closing)}`}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section aria-labelledby="month-numbers" className="flex flex-col gap-2">
        <h2 id="month-numbers" className="font-medium">
          This month
        </h2>
        <dl className="grid grid-cols-2 gap-3 rounded-xl border p-4 text-sm">
          <div>
            <dt className="text-muted-foreground">Spent</dt>
            <dd className="text-lg font-semibold tabular-nums">
              {formatTaka(s.totals.expenses)}
            </dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Cost per meal</dt>
            <dd className="text-lg font-semibold tabular-nums">
              {s.totals.costPerMeal === null
                ? "–"
                : formatTaka(s.totals.costPerMeal)}
            </dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Groceries ÷ meals</dt>
            <dd className="tabular-nums">
              {formatTaka(s.totals.mealPool)} ÷ {s.totals.mealUnits}
            </dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Electricity</dt>
            <dd className="tabular-nums">{formatTaka(s.totals.electricity)}</dd>
          </div>
          <div className="col-span-2">
            <dt className="text-muted-foreground">
              Cash in the fund (by the records)
            </dt>
            <dd className="tabular-nums">{formatTaka(s.fund.closing)}</dd>
          </div>
        </dl>
      </section>

      {warnings.length > 0 && (
        <section aria-labelledby="not-counted" className="flex flex-col gap-2">
          <h2 id="not-counted" className="font-medium">
            Before the month can close
          </h2>
          <ul className="flex flex-col gap-1 rounded-xl border border-amber-600/40 p-4 text-sm">
            {warnings.map((w) => (
              <li
                key={`${w.code}-${w.memberId ?? ""}-${w.expenseId ?? ""}-${w.paymentId ?? ""}`}
              >
                {issueLine(w, memberNames)}
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
