"use client";

import { useActionState } from "react";
import { FormMessage } from "@/components/page";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { guardForm } from "@/lib/safe-action";
import { createHousehold, type FormState } from "../actions";

const create = guardForm<FormState>(createHousehold);

export function CreateHouseholdForm() {
  const [state, action, pending] = useActionState(create, {});
  return (
    <form action={action} className="flex flex-col gap-4 rounded-xl border p-4">
      <h2 className="font-medium">Set up your household</h2>
      <div className="flex flex-col gap-2">
        <Label htmlFor="householdName">Household name</Label>
        <Input
          id="householdName"
          name="householdName"
          placeholder="e.g. Flat 4B"
          required
        />
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="myName">Your name</Label>
        <Input id="myName" name="myName" autoComplete="given-name" required />
      </div>
      <FormMessage error={state.error} />
      <Button type="submit" disabled={pending}>
        {pending ? "Creating…" : "Create household"}
      </Button>
      <p className="text-sm text-muted-foreground">
        You become its admin and Manager. You can hand either role to someone
        else later.
      </p>
    </form>
  );
}
