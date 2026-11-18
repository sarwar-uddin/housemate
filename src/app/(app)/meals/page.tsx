import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";
import { Loading, Page } from "@/components/page";
import {
  addDays,
  dayLabel,
  isValidDate,
  monthOf,
  todayInDhaka,
} from "@/domain/dates";
import { requireMembership } from "@/modules/households/queries";
import { MealDayEditor } from "@/modules/meals/components/meal-day-editor";
import { getMealDay } from "@/modules/meals/queries";

export default function MealsPage({ searchParams }: PageProps<"/meals">) {
  return (
    <Page title="Meals">
      <Suspense fallback={<Loading />}>
        <Meals searchParams={searchParams} />
      </Suspense>
    </Page>
  );
}

const navButton =
  "flex size-12 items-center justify-center rounded-full border text-foreground aria-disabled:pointer-events-none aria-disabled:opacity-30";

async function Meals({
  searchParams,
}: Pick<PageProps<"/meals">, "searchParams">) {
  const me = await requireMembership();
  const today = todayInDhaka();
  const { date: requested } = await searchParams;
  const date =
    typeof requested === "string" &&
    isValidDate(requested) &&
    requested <= today
      ? requested
      : today;
  const day = await getMealDay(me.householdId, date);
  const isToday = date === today;

  return (
    <>
      <nav
        aria-label="Choose a day"
        className="flex items-center justify-between gap-2"
      >
        <Link
          href={`/meals?date=${addDays(date, -1)}`}
          className={navButton}
          aria-label="Previous day"
        >
          <ChevronLeft aria-hidden className="size-6" />
        </Link>
        <div className="flex flex-col items-center">
          <p className="text-lg font-medium" aria-live="polite">
            {isToday ? "Today" : dayLabel(date)}
          </p>
          {isToday ? (
            <p className="text-sm text-muted-foreground">{dayLabel(date)}</p>
          ) : (
            <Link
              href="/meals"
              className="text-sm text-primary underline-offset-4 hover:underline"
            >
              Back to today
            </Link>
          )}
        </div>
        <Link
          href={isToday ? "/meals" : `/meals?date=${addDays(date, 1)}`}
          className={navButton}
          aria-label="Next day"
          aria-disabled={isToday}
          tabIndex={isToday ? -1 : undefined}
        >
          <ChevronRight aria-hidden className="size-6" />
        </Link>
      </nav>

      {day.locked && (
        <p
          role="status"
          className="rounded-xl border p-4 text-sm text-muted-foreground"
        >
          This month is finalized, so its meals can't be changed. An admin can
          reopen it.
        </p>
      )}

      <MealDayEditor
        key={date}
        householdId={me.householdId}
        date={date}
        people={day.people}
        locked={day.locked}
      />

      <Link
        href={`/meals/month?m=${monthOf(date).slice(0, 7)}`}
        className="flex h-11 items-center justify-center gap-2 rounded-lg border text-base"
      >
        <CalendarDays aria-hidden className="size-5" />
        Month view
      </Link>
    </>
  );
}
