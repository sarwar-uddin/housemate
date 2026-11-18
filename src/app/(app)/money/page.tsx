import { Suspense } from "react";
import { ComingSoon } from "@/components/coming-soon";
import { Loading, Page } from "@/components/page";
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
  await requireMembership();
  return (
    <ComingSoon>
      Your balance, line by line, deposits into the fund, payments to confirm,
      and who owes whom.
    </ComingSoon>
  );
}
