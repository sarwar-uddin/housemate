"use client";

import { useEffect, useState, useTransition } from "react";
import { FormMessage } from "@/components/page";
import { Button } from "@/components/ui/button";
import { failureMessage } from "@/lib/safe-action";
import {
  removePushSubscription,
  savePushSubscription,
  sendTestPush,
} from "../actions";

type State =
  | "checking"
  | "unsupported"
  | "no-server-key"
  | "blocked"
  | "off"
  | "on";

function keyBytes(base64url: string) {
  const padded = (base64url + "===".slice((base64url.length + 3) % 4))
    .replace(/-/g, "+")
    .replace(/_/g, "/");
  return Uint8Array.from(atob(padded), (c) => c.charCodeAt(0));
}

/**
 * Phone notifications while Housemate is closed. Honest about every state:
 * unsupported browsers, blocked permission, and what "sent" means.
 */
export function PhonePush({ publicKey }: { publicKey: string | null }) {
  const [state, setState] = useState<State>("checking");
  const [endpoint, setEndpoint] = useState<string | null>(null);
  const [message, setMessage] = useState<{ error?: string; message?: string }>(
    {},
  );
  const [pending, start] = useTransition();

  useEffect(() => {
    (async () => {
      if (
        !("serviceWorker" in navigator) ||
        !("PushManager" in window) ||
        !("Notification" in window)
      ) {
        return setState("unsupported");
      }
      if (!publicKey) return setState("no-server-key");
      if (Notification.permission === "denied") return setState("blocked");
      const registration = await navigator.serviceWorker.getRegistration();
      const sub = await registration?.pushManager.getSubscription();
      setEndpoint(sub?.endpoint ?? null);
      setState(sub ? "on" : "off");
    })().catch(() => setState("unsupported"));
  }, [publicKey]);

  const turnOn = () =>
    start(async () => {
      setMessage({});
      try {
        const permission = await Notification.requestPermission();
        if (permission !== "granted") {
          setState(permission === "denied" ? "blocked" : "off");
          return;
        }
        const registration = await navigator.serviceWorker.ready;
        const sub = await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: keyBytes(publicKey as string),
        });
        const json = sub.toJSON();
        const result = await savePushSubscription({
          endpoint: json.endpoint,
          keys: json.keys,
          userAgent: navigator.userAgent,
        });
        if (!result.ok) {
          await sub.unsubscribe();
          setMessage({ error: result.error });
          return;
        }
        setEndpoint(sub.endpoint);
        setState("on");
      } catch {
        setMessage({
          error:
            "This phone couldn't be set up for notifications. In-app notifications still work.",
        });
      }
    });

  const turnOff = () =>
    start(async () => {
      setMessage({});
      try {
        const registration = await navigator.serviceWorker.getRegistration();
        const sub = await registration?.pushManager.getSubscription();
        if (sub) {
          await removePushSubscription(sub.endpoint);
          await sub.unsubscribe();
        }
        setEndpoint(null);
        setState("off");
      } catch (error) {
        setMessage({ error: failureMessage(error) });
      }
    });

  const test = () =>
    start(async () => {
      if (!endpoint) return;
      try {
        const result = await sendTestPush(endpoint);
        setMessage(
          result.ok ? { message: result.message } : { error: result.message },
        );
      } catch (error) {
        setMessage({ error: failureMessage(error) });
      }
    });

  return (
    <section
      aria-labelledby="phone"
      className="flex flex-col gap-2 rounded-xl border p-4"
    >
      <h2 id="phone" className="font-medium">
        Notifications on this phone
      </h2>
      {state === "checking" && (
        <p className="text-sm text-muted-foreground">Checking…</p>
      )}
      {state === "unsupported" && (
        <p className="text-sm text-muted-foreground">
          This browser can't show notifications while Housemate is closed.
          You'll still see everything here, in the app. On Android, use Chrome
          and install Housemate to your home screen.
        </p>
      )}
      {state === "no-server-key" && (
        <p className="text-sm text-muted-foreground">
          Phone notifications aren't set up on the server yet.
        </p>
      )}
      {state === "blocked" && (
        <p className="text-sm text-muted-foreground">
          Notifications are blocked for Housemate. To allow them, open your
          browser's site settings for Housemate and turn notifications on, then
          come back here.
        </p>
      )}
      {state === "off" && (
        <>
          <p className="text-sm text-muted-foreground">
            Get payments to confirm, month-end news and reminders even when
            Housemate is closed.
          </p>
          <Button type="button" onClick={turnOn} disabled={pending}>
            {pending ? "Asking…" : "Turn on for this phone"}
          </Button>
        </>
      )}
      {state === "on" && (
        <>
          <p className="text-sm">
            On for this phone. The types switched on above are also sent here.
          </p>
          <div className="flex gap-2">
            <Button
              type="button"
              variant="outline"
              className="flex-1"
              onClick={test}
              disabled={pending}
            >
              Send a test
            </Button>
            <Button
              type="button"
              variant="ghost"
              className="flex-1"
              onClick={turnOff}
              disabled={pending}
            >
              Turn off
            </Button>
          </div>
        </>
      )}
      <FormMessage error={message.error} message={message.message} />
    </section>
  );
}
