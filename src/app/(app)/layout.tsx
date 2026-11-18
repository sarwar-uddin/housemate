import { BottomNav } from "@/components/bottom-nav";

// Every signed-in screen: content above, the five tabs pinned below.
export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <>
      <div className="flex flex-1 flex-col pb-[var(--nav-height)]">
        {children}
      </div>
      <BottomNav />
    </>
  );
}
