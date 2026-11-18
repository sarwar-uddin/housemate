import { Suspense } from "react";
import { Loading, Page } from "@/components/page";
import { todayInDhaka } from "@/domain/dates";
import { ExpenseForm } from "@/modules/expenses/components/expense-form";
import { getExpenseFormData } from "@/modules/expenses/queries";
import { requireMembership } from "@/modules/households/queries";
import { getItemsByIds } from "@/modules/shopping/queries";

export default function NewExpensePage({
  searchParams,
}: PageProps<"/expenses/new">) {
  return (
    <Page title="Add expense">
      <Suspense fallback={<Loading />}>
        <NewExpense searchParams={searchParams} />
      </Suspense>
    </Page>
  );
}

async function NewExpense({
  searchParams,
}: Pick<PageProps<"/expenses/new">, "searchParams">) {
  const [me, params] = await Promise.all([requireMembership(), searchParams]);
  const ids =
    typeof params.items === "string"
      ? params.items.split(",").filter((x) => /^[0-9a-f-]{36}$/i.test(x))
      : [];
  const items = await getItemsByIds(me.householdId, ids);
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
      shoppingItemIds={items.map((i) => i.id)}
      initial={{
        kind: "groceries",
        categoryId: groceries?.id ?? "",
        description: items
          .map((i) => (i.quantity ? `${i.name} (${i.quantity})` : i.name))
          .join(", ")
          .slice(0, 200),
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
