import { Suspense } from "react";
import { Loading, Page } from "@/components/page";
import { SubmitButton } from "@/components/submit-button";
import { dhakaDateTime } from "@/domain/dates";
import { cn } from "@/lib/utils";
import { requireMembership } from "@/modules/households/queries";
import { markAllRead, openNotification } from "@/modules/notifications/actions";
import { PreferenceToggle } from "@/modules/notifications/components/preference-toggle";
import { getNotifications } from "@/modules/notifications/queries";
import {
  NOTIFICATION_TYPES,
  type NotificationType,
} from "@/modules/notifications/types";
import { PhonePush } from "@/modules/push/components/phone-push";

export default function NotificationsPage() {
  return (
    <Page title="Notifications">
      <Suspense fallback={<Loading />}>
        <Notifications />
      </Suspense>
    </Page>
  );
}

async function Notifications() {
  const me = await requireMembership();
  const { items, prefs } = await getNotifications(me.memberId);
  const unread = items.filter((i) => !i.read).length;

  return (
    <>
      {items.length === 0 ? (
        <p className="text-muted-foreground">
          Nothing yet. You'll see payments to confirm, month-end news and
          reminders here.
        </p>
      ) : (
        <ul className="flex flex-col divide-y rounded-xl border">
          {items.map((n) => (
            <li key={n.id}>
              <form action={openNotification}>
                <input type="hidden" name="id" value={n.id} />
                <input type="hidden" name="href" value={n.href} />
                <button
                  type="submit"
                  className="flex w-full flex-col gap-1 p-4 text-left"
                >
                  <span
                    className={cn(
                      "flex items-center gap-2",
                      !n.read && "font-semibold",
                    )}
                  >
                    {!n.read && (
                      <span
                        aria-hidden
                        className="size-2 shrink-0 rounded-full bg-primary"
                      />
                    )}
                    {n.title}
                    {!n.read && <span className="sr-only"> (unread)</span>}
                  </span>
                  {n.body && (
                    <span className="text-sm text-muted-foreground">
                      {n.body}
                    </span>
                  )}
                  <time
                    dateTime={n.createdAt}
                    className="text-xs text-muted-foreground"
                  >
                    {dhakaDateTime(n.createdAt)}
                  </time>
                </button>
              </form>
            </li>
          ))}
        </ul>
      )}
      {unread > 0 && (
        <form action={markAllRead}>
          <SubmitButton variant="outline" className="w-full" busy="Marking…">
            Mark all as read
          </SubmitButton>
        </form>
      )}

      <section aria-labelledby="prefs" className="flex flex-col gap-2">
        <h2 id="prefs" className="font-medium">
          What to tell me about
        </h2>
        <div className="flex flex-col divide-y rounded-xl border">
          {(
            Object.entries(NOTIFICATION_TYPES) as [NotificationType, string][]
          ).map(([type, label]) => (
            <PreferenceToggle
              key={type}
              type={type}
              label={label}
              initial={prefs.get(type)?.inApp ?? true}
            />
          ))}
        </div>
        <p className="text-sm text-muted-foreground">
          These always appear inside Housemate.
        </p>
      </section>
      <PhonePush publicKey={process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? null} />
    </>
  );
}
