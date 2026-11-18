import { Plus } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";
import { Loading, Page } from "@/components/page";
import { ruleFor } from "@/domain/bills";
import { monthLabel, monthOf, todayInDhaka } from "@/domain/dates";
import { formatTaka } from "@/domain/money";
import { getBillInstances, getBills } from "@/modules/bills/queries";
import { getExpenseFormData } from "@/modules/expenses/queries";
import { requireMembership } from "@/modules/households/queries";

export default function BillsPage() {
  return (
    <Page title="Monthly bills">
      <Suspense fallback={<Loading />}>
        <Bills />
      </Suspense>
    </Page>
  );
}

const ordinal = (n: number) =>
  `${n}${n % 100 >= 11 && n % 100 <= 13 ? "th" : (["th", "st", "nd", "rd"][n % 10] ?? "th")}`;
const SPLIT: Record<string, string> = {
  equal: "split equally",
  percentage: "split by percentage",
  fixed_amount: "fixed shares",
};

async function Bills() {
  const me = await requireMembership();
  const today = todayInDhaka();
  const month = monthOf(today);
  const [bills, instances, { residents }] = await Promise.all([
    getBills(me.householdId),
    getBillInstances(me.householdId, month),
    getExpenseFormData(me.householdId),
  ]);
  const names = new Map(residents.map((r) => [r.id, r.name]));
  const isAdmin = me.role === "admin";
  const active = bills.filter((b) => b.active);
  const inactive = bills.filter((b) => !b.active);

  return (
    <>
      <Link href="/expenses" className="text-sm text-primary">
        ← Expenses
      </Link>
      <p className="text-muted-foreground">
        Rent, water, WiFi and other bills that come every month. Each one counts
        in the month it's paid.
      </p>

      {active.length === 0 && (
        <p className="rounded-xl border border-dashed p-4 text-muted-foreground">
          No bills set up yet.
          {isAdmin
            ? " Add rent, water, WiFi and maid below."
            : " An admin can add them."}
        </p>
      )}

      <ul className="flex flex-col gap-3">
        {active.map((b) => {
          const rule = ruleFor(b.rules, month);
          const done = instances.get(b.id);
          return (
            <li
              key={b.id}
              aria-label={b.name}
              className="flex flex-col gap-3 rounded-xl border p-4"
            >
              <div className="flex items-baseline justify-between gap-2">
                <h2 className="text-lg font-medium">{b.name}</h2>
                <span className="tabular-nums">{formatTaka(b.expected)}</span>
              </div>
              <p className="text-sm text-muted-foreground">
                Due on the {ordinal(b.dueDay)} ·{" "}
                {rule ? SPLIT[rule.method] : "no split for this month"}
              </p>
              {done ? (
                <Link href={`/expenses/${done.id}`} className="text-sm">
                  <span className="font-medium text-primary">
                    Paid in {monthLabel(month)}
                  </span>
                  : {formatTaka(done.amount)}{" "}
                  {done.payerType === "fund"
                    ? "from the fund"
                    : `by ${names.get(done.paidBy ?? "") ?? "someone"}`}
                  {done.forMonth &&
                    ` (for ${monthLabel(done.forMonth).split(" ")[0]})`}
                  {done.needsAllocation && (
                    <span className="block text-amber-700 dark:text-amber-400">
                      Needs an admin to split it
                    </span>
                  )}
                </Link>
              ) : (
                rule && (
                  <Link
                    href={`/expenses/bills/${b.id}/record`}
                    className="flex h-11 items-center justify-center rounded-lg bg-primary text-base font-medium text-primary-foreground"
                  >
                    Record this month's payment
                  </Link>
                )
              )}
              {isAdmin && (
                <Link
                  href={`/expenses/bills/${b.id}/edit`}
                  className="self-start text-sm text-muted-foreground underline-offset-4 hover:underline"
                >
                  Change amount or split
                </Link>
              )}
            </li>
          );
        })}
      </ul>

      {inactive.length > 0 && (
        <p className="text-sm text-muted-foreground">
          Not active:{" "}
          {inactive.map((b, i) => (
            <span key={b.id}>
              {i > 0 && ", "}
              {isAdmin ? (
                <Link
                  href={`/expenses/bills/${b.id}/edit`}
                  className="underline"
                >
                  {b.name}
                </Link>
              ) : (
                b.name
              )}
            </span>
          ))}
        </p>
      )}

      {isAdmin && (
        <Link
          href="/expenses/bills/new"
          className="flex h-11 items-center justify-center gap-2 rounded-lg border text-base"
        >
          <Plus aria-hidden className="size-5" />
          Add a bill
        </Link>
      )}
    </>
  );
}
