import { ChevronLeft, ChevronRight, Plus } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";
import { Loading, Page } from "@/components/page";
import {
  addMonths,
  dayLabel,
  isValidDate,
  monthLabel,
  monthOf,
  todayInDhaka,
} from "@/domain/dates";
import { formatTaka } from "@/domain/money";
import { payerLabel, SPLIT_LABEL } from "@/modules/expenses/labels";
import { getExpensesForMonth } from "@/modules/expenses/queries";
import { requireMembership } from "@/modules/households/queries";

export default function ExpensesPage({ searchParams }: PageProps<"/expenses">) {
  return (
    <Page title="Expenses">
      <Suspense fallback={<Loading />}>
        <Expenses searchParams={searchParams} />
      </Suspense>
    </Page>
  );
}

const navButton =
  "flex size-12 items-center justify-center rounded-full border aria-disabled:pointer-events-none aria-disabled:opacity-30";

async function Expenses({
  searchParams,
}: Pick<PageProps<"/expenses">, "searchParams">) {
  const me = await requireMembership();
  const thisMonth = monthOf(todayInDhaka());
  const { m } = await searchParams;
  const requested = typeof m === "string" ? `${m}-01` : "";
  const month =
    isValidDate(requested) && requested <= thisMonth ? requested : thisMonth;
  const { expenses, names, locked } = await getExpensesForMonth(
    me.householdId,
    month,
  );

  const live = expenses.filter((e) => !e.voided_at);
  const voided = expenses.filter((e) => e.voided_at);
  const total = live.reduce((t, e) => t + e.amount, 0);
  const groceries = live
    .filter((e) => e.allocation_method === "meal_pool")
    .reduce((t, e) => t + e.amount, 0);
  const electricity = live
    .filter((e) => e.allocation_method === "period_equal")
    .reduce((t, e) => t + e.amount, 0);
  const days = [...new Set(live.map((e) => e.expense_date))];
  const isCurrent = month === thisMonth;

  return (
    <>
      <nav
        aria-label="Choose a month"
        className="flex items-center justify-between"
      >
        <Link
          href={`/expenses?m=${addMonths(month, -1).slice(0, 7)}`}
          className={navButton}
          aria-label="Previous month"
        >
          <ChevronLeft aria-hidden className="size-6" />
        </Link>
        <p className="text-lg font-medium">{monthLabel(month)}</p>
        <Link
          href={`/expenses?m=${addMonths(month, 1).slice(0, 7)}`}
          className={navButton}
          aria-label="Next month"
          aria-disabled={isCurrent}
          tabIndex={isCurrent ? -1 : undefined}
        >
          <ChevronRight aria-hidden className="size-6" />
        </Link>
      </nav>

      <section aria-label="Month total" className="rounded-xl border p-4">
        <p className="text-sm text-muted-foreground">
          Spent in {monthLabel(month)}
        </p>
        <p className="text-3xl font-semibold tabular-nums">
          {formatTaka(total)}
        </p>
        <p className="mt-1 text-sm text-muted-foreground">
          Groceries {formatTaka(groceries)} · Electricity{" "}
          {formatTaka(electricity)} · Other{" "}
          {formatTaka(total - groceries - electricity)}
        </p>
      </section>

      <Link
        href="/shopping"
        className="flex h-11 items-center justify-between rounded-lg border px-4 text-base"
      >
        <span>To-buy list</span>
        <span className="text-sm text-muted-foreground">what needs buying</span>
      </Link>
      <Link
        href="/expenses/bills"
        className="flex h-11 items-center justify-between rounded-lg border px-4 text-base"
      >
        <span>Monthly bills</span>
        <span className="text-sm text-muted-foreground">
          Rent, water, WiFi…
        </span>
      </Link>

      {!locked && (
        <Link
          href="/expenses/new"
          className="flex h-12 items-center justify-center gap-2 rounded-lg bg-primary text-base font-medium text-primary-foreground"
        >
          <Plus aria-hidden className="size-5" />
          Add expense
        </Link>
      )}
      {locked && (
        <p className="text-sm text-muted-foreground">
          This month is finalized.
        </p>
      )}

      {live.length === 0 && (
        <p className="text-muted-foreground">
          Nothing recorded for this month yet.
        </p>
      )}

      {days.map((day) => (
        <section
          key={day}
          aria-label={dayLabel(day)}
          className="flex flex-col gap-2"
        >
          <h2 className="text-sm font-medium text-muted-foreground">
            {dayLabel(day)}
          </h2>
          <ul className="flex flex-col divide-y rounded-xl border">
            {live
              .filter((e) => e.expense_date === day)
              .map((e) => (
                <li key={e.id}>
                  <Link
                    href={`/expenses/${e.id}`}
                    className="flex items-center justify-between gap-3 p-4"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-medium">
                        {e.description}
                        {e.for_month && (
                          <span className="font-normal text-muted-foreground">
                            {" "}
                            · for {monthLabel(e.for_month).split(" ")[0]}
                          </span>
                        )}
                      </p>
                      {e.needs_allocation && (
                        <p className="text-sm text-amber-700 dark:text-amber-400">
                          Needs an admin to split it
                        </p>
                      )}
                      <p className="truncate text-sm text-muted-foreground">
                        {payerLabel(e, names)} ·{" "}
                        {SPLIT_LABEL[e.allocation_method]}
                      </p>
                    </div>
                    <p className="shrink-0 font-semibold tabular-nums">
                      {formatTaka(e.amount)}
                    </p>
                  </Link>
                </li>
              ))}
          </ul>
        </section>
      ))}

      {voided.length > 0 && (
        <details className="rounded-xl border p-4">
          <summary className="cursor-pointer text-sm text-muted-foreground">
            Voided ({voided.length}): kept for the record, not counted
          </summary>
          <ul className="mt-3 flex flex-col gap-2">
            {voided.map((e) => (
              <li key={e.id}>
                <Link
                  href={`/expenses/${e.id}`}
                  className="flex justify-between gap-3 text-sm"
                >
                  <span className="truncate line-through">{e.description}</span>
                  <span className="shrink-0 tabular-nums line-through">
                    {formatTaka(e.amount)}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </details>
      )}
    </>
  );
}
