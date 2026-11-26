"use client";

import { useActionState } from "react";
import { FormMessage } from "@/components/page";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { guardForm } from "@/lib/safe-action";
import { type AuthState, passwordAuth } from "@/modules/auth/actions";

const auth = guardForm<AuthState>(passwordAuth);

export function PasswordForm() {
  const [state, action, pending] = useActionState(auth, {});
  return (
    <form action={action} className="flex flex-col gap-4 rounded-xl border p-4">
      <p className="text-sm text-muted-foreground">
        Test accounts (local development only)
      </p>
      <div className="flex flex-col gap-2">
        <Label htmlFor="email">Email</Label>
        <Input
          id="email"
          name="email"
          type="email"
          autoComplete="email"
          required
        />
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="password">Password</Label>
        <Input
          id="password"
          name="password"
          type="password"
          autoComplete="current-password"
          minLength={8}
          required
        />
      </div>
      <FormMessage error={state.error} />
      <div className="flex gap-2">
        <Button
          type="submit"
          name="mode"
          value="sign-in"
          disabled={pending}
          className="flex-1"
        >
          {pending ? "Working…" : "Sign in"}
        </Button>
        <Button
          type="submit"
          name="mode"
          value="sign-up"
          variant="outline"
          disabled={pending}
          className="flex-1"
        >
          Create account
        </Button>
      </div>
    </form>
  );
}
