import { Suspense } from "react";
import { ComingSoon } from "@/components/coming-soon";
import { Loading, Page } from "@/components/page";
import { requireMembership } from "@/modules/households/queries";

export default function MealsPage() {
  return (
    <Page title="Meals">
      <Suspense fallback={<Loading />}>
        <Meals />
      </Suspense>
    </Page>
  );
}

async function Meals() {
  await requireMembership();
  return (
    <ComingSoon>
      Log everyone's meals and guests for each day, with big + and − buttons,
      and see the month's totals.
    </ComingSoon>
  );
}
