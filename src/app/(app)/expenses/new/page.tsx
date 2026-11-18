import { Suspense } from "react";
import { Loading, Page } from "@/components/page";
import { todayInDhaka } from "@/domain/dates";
import { ExpenseForm } from "@/modules/expenses/components/expense-form";
import { getExpenseFormData } from "@/modules/expenses/queries";
import { requireMembership } from "@/modules/households/queries";

export default function NewExpensePage() {
  return (
    <Page title="Add expense">
      <Suspense fallback={<Loading />}>
        <NewExpense />
      </Suspense>
    </Page>
  );
}

async function NewExpense() {
  const me = await requireMembership();
  const data = await getExpenseFormData(me.householdId);
  const today = todayInDhaka();
  const groceries = data.categories.find((c) => c.inMealPool);
  return (
    <ExpenseForm
      householdId={me.householdId}
      categories={data.categories}
      residents={data.residents}
      usesFund={data.usesFund}
      managerName={data.managerName}
      today={today}
      initial={{
        kind: "groceries",
        categoryId: groceries?.id ?? "",
        description: "",
        amount: "",
        date: today,
        payer: data.usesFund ? "fund" : me.memberId,
        method: "equal",
        equalIds: data.residents.map((r) => r.id),
        percents: {},
        amounts: {},
        reference: "",
        notes: "",
      }}
    />
  );
}
