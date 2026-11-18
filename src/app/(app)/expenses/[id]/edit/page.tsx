import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { Loading, Page } from "@/components/page";
import { todayInDhaka } from "@/domain/dates";
import { formatTaka } from "@/domain/money";
import { getCurrentUser } from "@/modules/auth/session";
import { ExpenseForm } from "@/modules/expenses/components/expense-form";
import { getExpense, getExpenseFormData } from "@/modules/expenses/queries";
import { requireMembership } from "@/modules/households/queries";

export default function EditExpensePage({
  params,
}: PageProps<"/expenses/[id]/edit">) {
  return (
    <Page title="Edit expense">
      <Suspense fallback={<Loading />}>
        <EditExpense params={params} />
      </Suspense>
    </Page>
  );
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const plain = (poisha: number) => formatTaka(poisha).replace("৳", "");

async function EditExpense({
  params,
}: Pick<PageProps<"/expenses/[id]/edit">, "params">) {
  const [me, user, { id }] = await Promise.all([
    requireMembership(),
    getCurrentUser(),
    params,
  ]);
  if (!UUID.test(id)) notFound();
  const [data, form] = await Promise.all([
    getExpense(me.householdId, id),
    getExpenseFormData(me.householdId),
  ]);
  if (!data) notFound();
  const { expense: e, shares, locked } = data;
  const canChange =
    !e.voided_at &&
    !locked &&
    !e.recurring_expense_id &&
    (e.created_by === user.id || me.role === "admin");
  if (!canChange) redirect(`/expenses/${id}`);

  const kind =
    e.allocation_method === "period_equal"
      ? "electricity"
      : e.allocation_method === "meal_pool" && e.category?.kind === "grocery"
        ? "groceries"
        : "other";
  const method =
    e.allocation_method === "period_equal"
      ? "equal"
      : (e.allocation_method as
          | "equal"
          | "percentage"
          | "fixed_amount"
          | "meal_pool");

  return (
    <ExpenseForm
      householdId={me.householdId}
      categories={form.categories}
      residents={form.residents}
      usesFund={form.usesFund}
      managerName={form.managerName}
      today={todayInDhaka()}
      expenseId={e.id}
      initial={{
        kind,
        categoryId: e.category?.id ?? "",
        description: e.description,
        amount: plain(e.amount),
        date: e.expense_date,
        payer: e.payer_type === "fund" ? "fund" : (e.paid_by_member_id ?? ""),
        method,
        equalIds:
          e.allocation_method === "equal"
            ? shares.map((s) => s.memberId)
            : form.residents.map((r) => r.id),
        percents:
          e.allocation_method === "percentage"
            ? Object.fromEntries(
                shares.map((s) => [s.memberId, String(s.weight / 100)]),
              )
            : {},
        amounts:
          e.allocation_method === "fixed_amount"
            ? Object.fromEntries(
                shares.map((s) => [s.memberId, plain(s.amount)]),
              )
            : {},
        reference: e.reference ?? "",
        notes: e.notes ?? "",
      }}
    />
  );
}
