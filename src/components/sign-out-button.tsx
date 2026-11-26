import { SubmitButton } from "@/components/submit-button";
import { signOut } from "@/modules/auth/actions";

export function SignOutButton() {
  return (
    <form action={signOut}>
      <SubmitButton variant="ghost" className="w-full" busy="Signing out…">
        Sign out
      </SubmitButton>
    </form>
  );
}
