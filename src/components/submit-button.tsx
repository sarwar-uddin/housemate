"use client";

import { type ComponentProps, useEffect, useState } from "react";
import { useFormStatus } from "react-dom";
import { Button } from "@/components/ui/button";

/** True once `pending` has lasted longer than `ms`: time to reassure. */
export function useSlow(pending: boolean, ms = 8000) {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    if (!pending) {
      setSlow(false);
      return;
    }
    const t = setTimeout(() => setSlow(true), ms);
    return () => clearTimeout(t);
  }, [pending, ms]);
  return slow;
}

/**
 * The label to show on a submit button: the normal label, then "Saving…"
 * while the request runs, then a slow-connection hint if it drags on.
 */
export function useBusyLabel(
  pending: boolean,
  label: string,
  busy = "Saving…",
): string {
  const slow = useSlow(pending);
  if (!pending) return label;
  return slow ? "Still working… slow connection" : busy;
}

/**
 * A submit button for plain `<form action={serverAction}>` forms (including
 * ones rendered by server components): disabled with a busy label while the
 * form is sending, so a tap always visibly does something.
 */
export function SubmitButton({
  children,
  busy = "Saving…",
  ...props
}: Omit<ComponentProps<typeof Button>, "children" | "type"> & {
  children: string;
  busy?: string;
}) {
  const { pending } = useFormStatus();
  const label = useBusyLabel(pending, children, busy);
  return (
    <Button
      type="submit"
      {...props}
      disabled={pending || props.disabled}
      aria-busy={pending}
    >
      {label}
    </Button>
  );
}
