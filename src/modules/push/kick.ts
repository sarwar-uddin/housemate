import "server-only";
import { after } from "next/server";
import { dispatchNow } from "./server";

/**
 * After an action that may have created notifications (payments, month end…),
 * send any queued ones to phones once the response has gone back, so the
 * person who acted doesn't wait for it.
 */
export function kickPush() {
  after(async () => {
    try {
      await dispatchNow();
    } catch (error) {
      console.error("push dispatch failed", error);
    }
  });
}
