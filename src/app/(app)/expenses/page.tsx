import { Suspense } from "react";
import { ComingSoon } from "@/components/coming-soon";
import { Loading, Page } from "@/components/page";
import { requireMembership } from "@/modules/households/queries";

export default function ExpensesPage() {
  return (
    <Page title="Expenses">
      <Suspense fallback={<Loading />}>
        <Expenses />
      </Suspense>
    </Page>
  );
}

async function Expenses() {
  await requireMembership();
  return (
    <ComingSoon>
      Add groceries, bills and electricity recharges, and see how each one is
      split.
    </ComingSoon>
  );
}
