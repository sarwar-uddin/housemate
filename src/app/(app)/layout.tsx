import { Suspense } from "react";
import { BottomNav, BottomNavPlaceholder } from "@/components/bottom-nav";
import { NotificationBell } from "@/modules/notifications/components/bell";

// Every signed-in screen: the bell top right, content, the five tabs pinned below.
export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <>
      <div className="relative mx-auto w-full max-w-md">
        <div className="absolute top-3 right-2 z-30">
          <Suspense fallback={null}>
            <NotificationBell />
          </Suspense>
        </div>
      </div>
      <div className="flex flex-1 flex-col pb-[var(--nav-height)]">
        {children}
      </div>
      <Suspense fallback={<BottomNavPlaceholder />}>
        <BottomNav />
      </Suspense>
    </>
  );
}
