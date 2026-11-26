import { Suspense } from "react";
import { FormMessage, Page } from "@/components/page";
import { SubmitButton } from "@/components/submit-button";
import { env } from "@/lib/env";
import { googleSignIn } from "@/modules/auth/actions";
import { PasswordForm } from "./password-form";

export default function SignInPage({ searchParams }: PageProps<"/sign-in">) {
  return (
    <Page title="Housemate">
      <p className="text-muted-foreground">
        Bills, meals and balances for your household. Invite only: sign in with
        the Google account your household admin invited.
      </p>
      <Suspense fallback={null}>
        <CallbackError searchParams={searchParams} />
      </Suspense>
      {env.googleAuth && (
        <form action={googleSignIn}>
          <SubmitButton size="lg" className="w-full" busy="Opening Google…">
            Continue with Google
          </SubmitButton>
        </form>
      )}
      {env.testPasswordAuth && <PasswordForm />}
      {!env.googleAuth && !env.testPasswordAuth && (
        <FormMessage error="Sign-in is not set up yet." />
      )}
    </Page>
  );
}

async function CallbackError({
  searchParams,
}: Pick<PageProps<"/sign-in">, "searchParams">) {
  const { error } = await searchParams;
  return typeof error === "string" ? <FormMessage error={error} /> : null;
}
