"use client";

import {
  unstable_isUnrecognizedActionError,
  unstable_rethrow,
} from "next/navigation";
import { toast } from "@/components/toast";

/**
 * Server actions can fail without returning anything: the phone is offline,
 * the request times out, or the app was redeployed while the page was open
 * (the old page then calls an action the new server no longer knows). Without
 * a guard those failures either vanish or blank the screen. These wrappers
 * turn them into a plain message, like any other error.
 */
export function failureMessage(
  error: unknown,
  fallback = "Couldn't reach Housemate, so nothing was saved. Check your connection and try again.",
): string {
  if (unstable_isUnrecognizedActionError(error)) {
    return "Housemate was just updated. Reload the page, then try again.";
  }
  if (typeof navigator !== "undefined" && !navigator.onLine) {
    return "You're offline. Nothing was saved. Try again when you're connected.";
  }
  return fallback;
}

type ErrorState = { error?: string };

/**
 * For `useActionState`: wraps a form action so a thrown failure becomes
 * `{ error }`, and shows a toast when it succeeds. `success` may depend on
 * the submitted form (e.g. "Confirmed" vs "Rejected").
 */
export function guardForm<S extends ErrorState>(
  action: (prev: S, formData: FormData) => Promise<S>,
  success?: string | ((formData: FormData, state: S) => string | undefined),
): (prev: S, formData: FormData) => Promise<S> {
  return async (prev, formData) => {
    try {
      const state = await action(prev, formData);
      if (!state?.error) {
        const text =
          typeof success === "function" ? success(formData, state) : success;
        if (text) toast(text);
      }
      return state;
    } catch (error) {
      unstable_rethrow(error); // redirects and not-found are not failures
      const message = failureMessage(error);
      toast(message, "error");
      return { ...prev, error: message };
    }
  };
}

/**
 * For actions called directly (`await saveThing(...)`): a thrown failure
 * becomes `{ ok: false, error }`, and a success shows `success` as a toast.
 */
export async function guardCall<R extends { ok: boolean }>(
  call: () => Promise<R>,
  success?: string,
): Promise<R | { ok: false; error: string }> {
  try {
    const result = await call();
    if (result.ok && success) toast(success);
    return result;
  } catch (error) {
    unstable_rethrow(error);
    const message = failureMessage(error);
    toast(message, "error");
    return { ok: false, error: message };
  }
}
