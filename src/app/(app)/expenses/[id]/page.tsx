import { Pencil } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Loading, Page } from "@/components/page";
import { dayLabel, dhakaDateTime, isValidDate } from "@/domain/dates";
import { formatTaka } from "@/domain/money";
import { getCurrentUser } from "@/modules/auth/session";
import { ResplitForm } from "@/modules/bills/components/resplit-form";
import { VoidForm } from "@/modules/expenses/components/void-form";
import { payerLabel, SPLIT_LABEL } from "@/modules/expenses/labels";
import { getExpense, getExpenseFormData } from "@/modules/expenses/queries";
import { requireMembership } from "@/modules/households/queries";

export default function ExpensePage({ params }: PageProps<"/expenses/[id]">) {
  return (
    <Page title="Expense">
      <Suspense fallback={<Loading />}>
        <ExpenseDetail params={params} />
      </Suspense>
    </Page>
  );
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function ExpenseDetail({
  params,
}: Pick<PageProps<"/expenses/[id]">, "params">) {
  const [me, user, { id }] = await Promise.all([
    requireMembership(),
    getCurrentUser(),
    params,
  ]);
  if (!UUID.test(id)) notFound();
  const [data, { residents }] = await Promise.all([
    getExpense(me.householdId, id),
    getExpenseFormData(me.householdId),
  ]);
  if (!data) notFound();
  const { expense: e, shares, names, locked, history, creatorName } = data;
  const voided = Boolean(e.voided_at);
  const canVoid =
    !voided && !locked && (e.created_by === user.id || me.role === "admin");
  // a month's bill is changed by voiding and recording it again, or by re-splitting
  const canEdit = canVoid && !e.recurring_expense_id;
  const needsSplit = e.needs_allocation && !voided && !locked;

  return (
    <>
      <Link
        href={`/expenses?m=${e.expense_date.slice(0, 7)}`}
        className="text-sm text-primary"
      >
        ← All expenses
      </Link>

      {needsSplit && (
        <p
          role="status"
          className="rounded-xl border border-amber-600/50 p-4 text-sm"
        >
          This came to {formatTaka(e.amount)}, not the usual amount, so its
          fixed split doesn't fit.{" "}
          {me.role === "admin"
            ? "Split it below."
            : "An admin needs to split it."}{" "}
          Until then it isn't counted.
        </p>
      )}
      {needsSplit && me.role === "admin" && (
        <ResplitForm expenseId={e.id} amount={e.amount} residents={residents} />
      )}

      {voided && (
        <p
          role="status"
          className="rounded-xl border border-destructive/40 p-4 text-sm"
        >
          <strong>Voided</strong>: {e.void_reason}. Kept for the record; it
          doesn't count.
        </p>
      )}

      <section className="flex flex-col gap-1">
        <p
          className={
            voided
              ? "text-3xl font-semibold tabular-nums line-through"
              : "text-3xl font-semibold tabular-nums"
          }
        >
          {formatTaka(e.amount)}
        </p>
        <h2 className="text-lg font-medium">{e.description}</h2>
        <p className="text-sm text-muted-foreground">
          {e.category?.name} ·{" "}
          {isValidDate(e.expense_date)
            ? dayLabel(e.expense_date)
            : e.expense_date}
        </p>
        <p className="text-sm text-muted-foreground">{payerLabel(e, names)}</p>
        {e.reference && (
          <p className="text-sm text-muted-foreground">
            Reference: {e.reference}
          </p>
        )}
        {e.notes && <p className="mt-2 text-sm">{e.notes}</p>}
      </section>

      <section aria-labelledby="split" className="flex flex-col gap-2">
        <h2 id="split" className="font-medium">
          {SPLIT_LABEL[e.allocation_method]}
        </h2>
        {e.allocation_method === "meal_pool" && (
          <p className="text-sm text-muted-foreground">
            Added to this month's grocery pool. At month end, each person pays
            for the meals they and their guests ate.
          </p>
        )}
        {e.allocation_method === "period_equal" && (
          <p className="text-sm text-muted-foreground">
            Added to this month's electricity. At month end, all recharges are
            added up and split equally.
          </p>
        )}
        {shares.length > 0 && (
          <ul className="flex flex-col divide-y rounded-xl border">
            {shares.map((s) => (
              <li key={s.memberId} className="flex justify-between p-3">
                <span>
                  {s.name}
                  {e.allocation_method === "percentage" && (
                    <span className="text-muted-foreground">
                      {" "}
                      · {(s.weight / 100).toString()}%
                    </span>
                  )}
                </span>
                <span className="tabular-nums">{formatTaka(s.amount)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="history" className="flex flex-col gap-2">
        <h2 id="history" className="font-medium">
          History
        </h2>
        <ul className="flex flex-col gap-1 text-sm text-muted-foreground">
          {history.length === 0 && <li>Added by {creatorName}.</li>}
          {history.map((h) => (
            <li key={h.id}>
              {dhakaDateTime(h.created_at)} · {h.summary}
            </li>
          ))}
        </ul>
      </section>

      {canVoid && (
        <div className="flex flex-col gap-2">
          {canEdit && (
            <Link
              href={`/expenses/${e.id}/edit`}
              className="flex h-11 items-center justify-center gap-2 rounded-lg border text-base"
            >
              <Pencil aria-hidden className="size-4" />
              Edit
            </Link>
          )}
          <VoidForm expenseId={e.id} />
        </div>
      )}
      {!canVoid && !voided && locked && (
        <p className="text-sm text-muted-foreground">
          This month is finalized, so this expense can't be changed.
        </p>
      )}
    </>
  );
}
