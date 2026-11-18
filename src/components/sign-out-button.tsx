import { Button } from "@/components/ui/button";
import { signOut } from "@/modules/auth/actions";

export function SignOutButton() {
  return (
    <form action={signOut}>
      <Button type="submit" variant="ghost" className="w-full">
        Sign out
      </Button>
    </form>
  );
}
