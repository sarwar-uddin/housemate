import { Suspense } from "react";
import { ComingSoon } from "@/components/coming-soon";
import { Loading, Page } from "@/components/page";
import { requireMembership } from "@/modules/households/queries";

export default function HomePage() {
  return (
    <Page title="Home">
      <Suspense fallback={<Loading />}>
        <Home />
      </Suspense>
    </Page>
  );
}

async function Home() {
  const me = await requireMembership();
  return (
    <>
      <p className="text-muted-foreground">
        {me.householdName} · signed in as {me.displayName}
      </p>
      <ComingSoon>
        This month at a glance: what you owe, what you've paid, who still needs
        to pay, and upcoming bills.
      </ComingSoon>
    </>
  );
}
