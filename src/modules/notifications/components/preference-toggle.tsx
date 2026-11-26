"use client";

import { useState, useTransition } from "react";
import { guardCall } from "@/lib/safe-action";
import { setPreference } from "../actions";
import type { NotificationType } from "../types";

export function PreferenceToggle({
  type,
  label,
  initial,
}: {
  type: NotificationType;
  label: string;
  initial: boolean;
}) {
  const [on, setOn] = useState(initial);
  const [pending, start] = useTransition();
  return (
    <label className="flex min-h-12 items-center gap-3 px-4">
      <input
        type="checkbox"
        className="size-5 accent-[var(--primary)]"
        checked={on}
        disabled={pending}
        onChange={(e) => {
          const next = e.target.checked;
          setOn(next);
          start(async () => {
            const result = await guardCall(
              () => setPreference({ type, inApp: next }),
              next ? "Turned on" : "Turned off",
            );
            if (!result.ok) setOn(!next);
          });
        }}
      />
      <span className="flex-1 text-sm">{label}</span>
    </label>
  );
}
