"use client";

import { House, ReceiptText, Users, Utensils, Wallet } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

const TABS = [
  { href: "/", label: "Home", icon: House },
  { href: "/meals", label: "Meals", icon: Utensils },
  { href: "/expenses", label: "Expenses", icon: ReceiptText },
  { href: "/money", label: "Money", icon: Wallet },
  { href: "/house", label: "House", icon: Users },
] as const;

export function BottomNav() {
  return <Tabs pathname={usePathname()} />;
}

/**
 * Same bar with no tab highlighted. Shown while the address isn't known yet
 * (pages like /expenses/[id] can't know it ahead of time), so the bar never
 * disappears or jumps.
 */
export function BottomNavPlaceholder() {
  return <Tabs pathname={null} />;
}

function Tabs({ pathname }: { pathname: string | null }) {
  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-40 border-t bg-background/95 pb-[env(safe-area-inset-bottom)] backdrop-blur supports-[backdrop-filter]:bg-background/80"
    >
      <ul className="mx-auto grid h-16 max-w-md grid-cols-5">
        {TABS.map(({ href, label, icon: Icon }) => {
          const active =
            pathname !== null &&
            (href === "/" ? pathname === "/" : pathname.startsWith(href));
          return (
            <li key={href}>
              <Link
                href={href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex h-full flex-col items-center justify-center gap-1 text-xs font-medium text-muted-foreground transition-colors",
                  "focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring",
                  active && "text-primary",
                )}
              >
                <Icon
                  aria-hidden
                  className="size-6"
                  strokeWidth={active ? 2.25 : 1.75}
                />
                {label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
