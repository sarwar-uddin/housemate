import { redirect } from "next/navigation";
import { Suspense } from "react";
import { FormMessage, Loading, Page } from "@/components/page";
import { SignOutButton } from "@/components/sign-out-button";
import { SubmitButton } from "@/components/submit-button";
import { acceptInvitation } from "@/modules/households/actions";
import { CreateHouseholdForm } from "@/modules/households/components/create-household-form";
import { getMembership, getWelcomeState } from "@/modules/households/queries";

export default function WelcomePage({ searchParams }: PageProps<"/welcome">) {
  return (
    <Page title="Welcome">
      <Suspense fallback={<Loading />}>
        <Welcome searchParams={searchParams} />
      </Suspense>
    </Page>
  );
}

async function Welcome({
  searchParams,
}: Pick<PageProps<"/welcome">, "searchParams">) {
  if (await getMembership()) redirect("/");
  const [{ email, invitations, canCreate }, { error }] = await Promise.all([
    getWelcomeState(),
    searchParams,
  ]);

  return (
    <>
      {typeof error === "string" && <FormMessage error={error} />}
      {invitations.map((inv) => (
        <form
          key={inv.id}
          action={acceptInvitation}
          className="flex flex-col gap-3 rounded-xl border p-4"
        >
          <input type="hidden" name="invitationId" value={inv.id} />
          <p>
            {inv.invited_by} invited you to{" "}
            <strong>{inv.household_name}</strong> as {inv.invited_as}.
          </p>
          <SubmitButton busy="Joining…">{`Join ${inv.household_name}`}</SubmitButton>
        </form>
      ))}
      {canCreate && <CreateHouseholdForm />}
      {invitations.length === 0 && !canCreate && (
        <p>
          You're signed in as <strong>{email}</strong>, but this account hasn't
          been invited to a household. Ask your household admin to invite this
          email.
        </p>
      )}
      <SignOutButton />
    </>
  );
}
