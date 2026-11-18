import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Loading, Page } from "@/components/page";
import { getMembership } from "@/modules/households/queries";

export default function Home() {
  return (
    <Suspense
      fallback={
        <Page title="Housemate">
          <Loading />
        </Page>
      }
    >
      <Route />
    </Suspense>
  );
}

// The home screen arrives in slice 4; for now send people where they belong.
async function Route(): Promise<never> {
  const membership = await getMembership();
  redirect(membership ? "/house" : "/welcome");
}
