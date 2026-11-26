"use client";

import { useActionState, useState } from "react";
import { FormMessage } from "@/components/page";
import { Button } from "@/components/ui/button";
import { guardForm } from "@/lib/safe-action";
import { type FormState, removeMember, setManager, setRole } from "../actions";
import type { HouseholdMember } from "../queries";

const roleGuarded = guardForm<FormState>(setRole, "Role changed");
const managerGuarded = guardForm<FormState>(setManager, "Manager changed");
const removeGuarded = guardForm<FormState>(removeMember, "Removed");

export function MemberActions({
  member,
  householdId,
  isMe,
}: {
  member: HouseholdMember;
  householdId: string;
  isMe: boolean;
}) {
  const [roleState, roleAction, rolePending] = useActionState<
    FormState,
    FormData
  >(roleGuarded, {});
  const [managerState, managerAction, managerPending] = useActionState<
    FormState,
    FormData
  >(managerGuarded, {});
  const [removeState, removeAction, removePending] = useActionState<
    FormState,
    FormData
  >(removeGuarded, {});
  const [confirmRemove, setConfirmRemove] = useState(false);
  const error = roleState.error ?? managerState.error ?? removeState.error;

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap gap-2">
        <form action={roleAction}>
          <input type="hidden" name="memberId" value={member.id} />
          <input
            type="hidden"
            name="role"
            value={member.role === "admin" ? "member" : "admin"}
          />
          <Button
            type="submit"
            variant="outline"
            size="sm"
            disabled={rolePending}
          >
            {rolePending
              ? "Saving…"
              : member.role === "admin"
                ? "Remove admin"
                : "Make admin"}
          </Button>
        </form>
        {!member.isManager && (
          <form action={managerAction}>
            <input type="hidden" name="memberId" value={member.id} />
            <input type="hidden" name="householdId" value={householdId} />
            <Button
              type="submit"
              variant="outline"
              size="sm"
              disabled={managerPending}
            >
              {managerPending ? "Saving…" : "Make Manager"}
            </Button>
          </form>
        )}
        {!isMe && (
          <form action={removeAction}>
            <input type="hidden" name="memberId" value={member.id} />
            {confirmRemove ? (
              <Button
                type="submit"
                variant="destructive"
                size="sm"
                disabled={removePending}
              >
                {removePending
                  ? "Removing…"
                  : `Tap again to remove ${member.displayName}`}
              </Button>
            ) : (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setConfirmRemove(true)}
              >
                Remove
              </Button>
            )}
          </form>
        )}
      </div>
      <FormMessage error={error} />
    </div>
  );
}
