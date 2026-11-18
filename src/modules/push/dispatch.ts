// Sends queued notifications to subscribed phones. The decisions (what counts
// as accepted, when a subscription is dead) live here, apart from the network
// and database, so they can be tested with fakes.

export type Queued = {
  id: string;
  userId: string;
  title: string;
  body: string;
  href: string;
};
export type Subscription = {
  id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
};
export type SendOutcome = { ok: true } | { ok: false; gone: boolean };

export type Deps = {
  queued: () => Promise<Queued[]>;
  subscriptionsFor: (userId: string) => Promise<Subscription[]>;
  send: (sub: Subscription, payload: string) => Promise<SendOutcome>;
  markNotification: (
    id: string,
    status: "accepted" | "failed",
  ) => Promise<void>;
  markSubscription: (
    id: string,
    outcome: "ok" | "gone" | "error",
  ) => Promise<void>;
};

/**
 * "accepted" = at least one of the person's phones' push services took it.
 * That is all a server can know; it never means "seen".
 */
export async function dispatchQueued(
  deps: Deps,
): Promise<{ accepted: number; failed: number }> {
  let accepted = 0;
  let failed = 0;
  const cache = new Map<string, Subscription[]>();
  for (const n of await deps.queued()) {
    let subs = cache.get(n.userId);
    if (!subs) {
      subs = await deps.subscriptionsFor(n.userId);
      cache.set(n.userId, subs);
    }
    const payload = JSON.stringify({
      title: n.title,
      body: n.body,
      href: n.href,
      tag: n.id,
    });
    let any = false;
    for (const sub of subs) {
      const outcome = await deps.send(sub, payload);
      if (outcome.ok) any = true;
      await deps.markSubscription(
        sub.id,
        outcome.ok ? "ok" : outcome.gone ? "gone" : "error",
      );
    }
    await deps.markNotification(n.id, any ? "accepted" : "failed");
    if (any) accepted++;
    else failed++;
  }
  return { accepted, failed };
}
