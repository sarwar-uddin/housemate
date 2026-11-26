"use client";

import { useActionState } from "react";
import { FormMessage } from "@/components/page";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { guardForm } from "@/lib/safe-action";
import { type FormState, inviteMember } from "../actions";

// success is the inline message below, so no toast
const invite = guardForm<FormState>(inviteMember);

export function InviteForm({ householdId }: { householdId: string }) {
  const [state, action, pending] = useActionState(invite, {});
  return (
    <form
      action={action}
      // reset the fields after a successful invite
      key={state.message}
      className="flex flex-col gap-4 rounded-xl border p-4"
    >
      <h2 className="font-medium">Invite someone</h2>
      <input type="hidden" name="householdId" value={householdId} />
      <div className="flex flex-col gap-2">
        <Label htmlFor="displayName">Name</Label>
        <Input id="displayName" name="displayName" required />
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="inviteEmail">Their Google account email</Label>
        <Input
          id="inviteEmail"
          name="email"
          type="email"
          inputMode="email"
          required
        />
      </div>
      <FormMessage error={state.error} message={state.message} />
      <Button type="submit" disabled={pending}>
        {pending ? "Inviting…" : "Send invite"}
      </Button>
      <p className="text-sm text-muted-foreground">
        Only this email can join. Tell them to open Housemate and sign in with
        it.
      </p>
    </form>
  );
}
