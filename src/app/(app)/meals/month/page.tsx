import { ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";
import { Loading, Page } from "@/components/page";
import {
  addMonths,
  daysInMonth,
  isValidDate,
  monthLabel,
  monthOf,
  todayInDhaka,
  weekday,
} from "@/domain/dates";
import { monthSummary } from "@/domain/meals";
import { cn } from "@/lib/utils";
import { requireMembership } from "@/modules/households/queries";
import { MealRate } from "@/modules/insights/components/meal-rate";
import { getMealMonth } from "@/modules/meals/queries";

export default function MealMonthPage({
  searchParams,
}: PageProps<"/meals/month">) {
  return (
    <Page title="Meals by month">
      <Suspense fallback={<Loading />}>
        <MealMonth searchParams={searchParams} />
      </Suspense>
    </Page>
  );
}

// Weeks start on Saturday, as on most Bangladeshi calendars.
const WEEK = ["Sat", "Sun", "Mon", "Tue", "Wed", "Thu", "Fri"];
const column = (date: string) => (weekday(date) + 1) % 7;
const navButton =
  "flex size-12 items-center justify-center rounded-full border aria-disabled:pointer-events-none aria-disabled:opacity-30";

async function MealMonth({
  searchParams,
}: Pick<PageProps<"/meals/month">, "searchParams">) {
  const me = await requireMembership();
  const today = todayInDhaka();
  const thisMonth = monthOf(today);
  const { m } = await searchParams;
  const requested = typeof m === "string" ? `${m}-01` : "";
  const month =
    isValidDate(requested) && requested <= thisMonth ? requested : thisMonth;

  const data = await getMealMonth(me.householdId, month);
  const days = daysInMonth(month);
  const expectedIds = data.people.filter((p) => p.active).map((p) => p.id);
  const summary = monthSummary({
    days,
    memberIds: expectedIds,
    records: data.records,
    lastExpectedDay: today,
    firstExpectedDay: data.startedOn,
  });
  const names = new Map(data.people.map((p) => [p.id, p.name]));
  const totals = monthSummary({
    days,
    memberIds: data.people.map((p) => p.id),
    records: data.records,
    lastExpectedDay: today,
    firstExpectedDay: data.startedOn,
  }).people;
  const incompleteDays = summary.days.filter(
    (d) => d.missing.length > 0,
  ).length;
  const isCurrent = month === thisMonth;

  return (
    <>
      <nav
        aria-label="Choose a month"
        className="flex items-center justify-between"
      >
        <Link
          href={`/meals/month?m=${addMonths(month, -1).slice(0, 7)}`}
          className={navButton}
          aria-label="Previous month"
        >
          <ChevronLeft aria-hidden className="size-6" />
        </Link>
        <p className="text-lg font-medium">{monthLabel(month)}</p>
        <Link
          href={`/meals/month?m=${addMonths(month, 1).slice(0, 7)}`}
          className={navButton}
          aria-label="Next month"
          aria-disabled={isCurrent}
          tabIndex={isCurrent ? -1 : undefined}
        >
          <ChevronRight aria-hidden className="size-6" />
        </Link>
      </nav>

      <section aria-label="Calendar">
        <div
          className="grid grid-cols-7 gap-1 text-center text-xs text-muted-foreground"
          aria-hidden
        >
          {WEEK.map((d) => (
            <div key={d}>{d}</div>
          ))}
        </div>
        <ol className="mt-1 grid grid-cols-7 gap-1">
          {summary.days.map((d, i) => {
            const n = Number(d.date.slice(8));
            const incomplete = d.missing.length > 0;
            // past days are always viewable; only expected days can be "missing"
            const past = d.date <= today;
            const label = !past
              ? `${n}: not yet`
              : incomplete
                ? `${n}: not recorded for ${d.missing.map((id) => names.get(id)).join(", ")}`
                : d.units === null
                  ? `${n}: nothing recorded`
                  : `${n}: ${d.units} meal${d.units === 1 ? "" : "s"}`;
            return (
              <li
                key={d.date}
                style={
                  i === 0 ? { gridColumnStart: column(d.date) + 1 } : undefined
                }
              >
                {past ? (
                  <Link
                    href={`/meals?date=${d.date}`}
                    className={cn(
                      "flex h-14 flex-col items-center justify-center rounded-lg border text-sm",
                      incomplete &&
                        "border-dashed border-amber-600 dark:border-amber-400",
                      d.date === today && "ring-2 ring-primary",
                    )}
                  >
                    {/* the spoken name starts with the visible day number, then
                        says in words what the number and "!" mean */}
                    <span className="text-xs text-muted-foreground">
                      {n}
                      <span className="sr-only">
                        {label.slice(String(n).length)}
                      </span>
                    </span>
                    <span
                      aria-hidden
                      className={cn(
                        "font-medium tabular-nums",
                        incomplete && "text-amber-700 dark:text-amber-400",
                      )}
                    >
                      {d.units ?? "–"}
                      {incomplete && " !"}
                    </span>
                  </Link>
                ) : (
                  <span className="flex h-14 items-start justify-center rounded-lg pt-2 text-xs text-muted-foreground">
                    {n}
                    <span className="sr-only"> not yet</span>
                  </span>
                )}
              </li>
            );
          })}
        </ol>
        <p className="mt-2 text-sm text-muted-foreground">
          Numbers are the day's meals including guests.{" "}
          <span className="text-amber-700 dark:text-amber-400">!</span> means
          someone hasn't recorded that day; not recorded is different from zero.
        </p>
      </section>

      {data.locked && (
        <p className="text-sm text-muted-foreground">
          This month is finalized.
        </p>
      )}

      <section aria-labelledby="month-totals" className="flex flex-col gap-3">
        <h2 id="month-totals" className="font-medium">
          {monthLabel(month)} totals
        </h2>
        <ul className="flex flex-col divide-y rounded-xl border">
          {totals.map((p) => {
            const missing =
              summary.people.find((x) => x.memberId === p.memberId)?.missingDays
                .length ?? 0;
            return (
              <li
                key={p.memberId}
                className="flex items-center justify-between gap-3 p-4"
              >
                <div>
                  <p className="font-medium">{names.get(p.memberId)}</p>
                  <p className="text-sm text-muted-foreground">
                    {p.personal} own
                    {p.guests > 0
                      ? ` + ${p.guests} guest${p.guests === 1 ? "" : "s"}`
                      : ""}
                    {missing > 0 && (
                      <span className="text-amber-700 dark:text-amber-400">
                        {" "}
                        · {missing} day{missing === 1 ? "" : "s"} not recorded
                      </span>
                    )}
                  </p>
                </div>
                <p className="text-2xl font-semibold tabular-nums">
                  {p.units}
                  <span className="sr-only"> meals</span>
                </p>
              </li>
            );
          })}
        </ul>
        <p className="text-sm text-muted-foreground">
          {summary.totalUnits} meals in all
          {incompleteDays > 0 &&
            ` · ${incompleteDays} day${incompleteDays === 1 ? "" : "s"} with missing records`}
          . The cost per meal appears once groceries are being recorded.
        </p>
      </section>
      <MealRate householdId={me.householdId} />
    </>
  );
}
