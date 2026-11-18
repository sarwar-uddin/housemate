"use client";

import { useActionState, useState } from "react";
import { FormMessage } from "@/components/page";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { type DecideState, decidePayment, reversePayment } from "../actions";

export function DecideForm({ paymentId }: { paymentId: string }) {
  const [state, action, pending] = useActionState<DecideState, FormData>(
    decidePayment,
    {},
  );
  const [rejecting, setRejecting] = useState(false);
  return (
    <form action={action} className="flex flex-col gap-2">
      <input type="hidden" name="paymentId" value={paymentId} />
      {rejecting && (
        <Input
          name="reason"
          aria-label="Why are you rejecting it?"
          placeholder="e.g. not received yet"
          maxLength={200}
          required
        />
      )}
      <div className="flex gap-2">
        {!rejecting && (
          <Button
            type="submit"
            name="decision"
            value="confirm"
            disabled={pending}
            className="flex-1"
          >
            Confirm received
          </Button>
        )}
        {rejecting ? (
          <>
            <Button
              type="submit"
              name="decision"
              value="reject"
              variant="destructive"
              disabled={pending}
              className="flex-1"
            >
              Reject it
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => setRejecting(false)}
              className="flex-1"
            >
              Back
            </Button>
          </>
        ) : (
          <Button
            type="button"
            variant="outline"
            onClick={() => setRejecting(true)}
            className="flex-1"
          >
            Not received
          </Button>
        )}
      </div>
      <FormMessage error={state.error} />
    </form>
  );
}

export function ReverseForm({ paymentId }: { paymentId: string }) {
  const [state, action, pending] = useActionState<DecideState, FormData>(
    reversePayment,
    {},
  );
  const [open, setOpen] = useState(false);
  if (!open) {
    return (
      <Button
        type="button"
        variant="ghost"
        size="sm"
        className="self-start text-muted-foreground"
        onClick={() => setOpen(true)}
      >
        Undo with a reversal
      </Button>
    );
  }
  return (
    <form action={action} className="flex flex-col gap-2">
      <input type="hidden" name="paymentId" value={paymentId} />
      <p className="text-sm text-muted-foreground">
        Confirmed payments can't be edited. A reversal sends the same amount
        back the other way, and also needs confirming.
      </p>
      <Input
        name="reason"
        aria-label="Why reverse it?"
        placeholder="e.g. sent to the wrong person"
        maxLength={200}
        required
      />
      <Button type="submit" variant="destructive" size="sm" disabled={pending}>
        Record the reversal
      </Button>
      <FormMessage error={state.error} />
    </form>
  );
}
