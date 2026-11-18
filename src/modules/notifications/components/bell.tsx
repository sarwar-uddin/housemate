import { Bell } from "lucide-react";
import Link from "next/link";
import { getMembership } from "@/modules/households/queries";
import { getUnreadCount } from "../queries";

/** Top-right bell with the unread count, on every signed-in screen. */
export async function NotificationBell() {
  const me = await getMembership();
  if (!me) return null;
  const unread = await getUnreadCount(me.memberId);
  return (
    <Link
      href="/notifications"
      aria-label={unread ? `Notifications, ${unread} unread` : "Notifications"}
      className="relative flex size-12 items-center justify-center rounded-full"
    >
      <Bell aria-hidden className="size-6" />
      {unread > 0 && (
        <span className="absolute top-1.5 right-1.5 min-w-5 rounded-full bg-primary px-1 text-center text-xs font-semibold text-primary-foreground">
          {unread > 9 ? "9+" : unread}
        </span>
      )}
    </Link>
  );
}
