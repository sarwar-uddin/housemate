"use client";

import { useSyncExternalStore } from "react";
import { cn } from "@/lib/utils";

/**
 * A deliberately tiny toast: one short message at a time, announced to screen
 * readers, sitting above the bottom navigation. Call `toast("Saved")` or
 * `toast("Couldn't save", "error")` from any client code.
 */
type Toast = { id: number; text: string; kind: "success" | "error" };

let current: Toast | null = null;
let timer: ReturnType<typeof setTimeout> | undefined;
let nextId = 1;
const listeners = new Set<() => void>();
const emit = () => {
  for (const l of listeners) l();
};

export function toast(text: string, kind: Toast["kind"] = "success") {
  current = { id: nextId++, text, kind };
  clearTimeout(timer);
  // errors stay longer: they usually need reading
  timer = setTimeout(dismiss, kind === "error" ? 7000 : 3000);
  emit();
}

function dismiss() {
  current = null;
  emit();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function Toaster() {
  const t = useSyncExternalStore(
    subscribe,
    () => current,
    () => null,
  );
  return (
    // The live region announces each toast; no role on the toast itself, so it
    // doesn't compete with the form's own inline status or alert.
    <div
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 bottom-[calc(var(--nav-height,0px)+1rem)] z-50 flex justify-center px-4"
    >
      {t && (
        <button
          key={t.id}
          type="button"
          onClick={dismiss}
          className={cn(
            "pointer-events-auto max-w-md rounded-xl px-4 py-3 text-left text-sm shadow-lg",
            t.kind === "success"
              ? "bg-foreground text-background"
              : "bg-destructive text-white",
          )}
        >
          {t.text}
        </button>
      )}
    </div>
  );
}
