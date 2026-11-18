import type { ReactNode } from "react";

/** Honest placeholder for a tab whose feature isn't built yet. */
export function ComingSoon({ children }: { children: ReactNode }) {
  return (
    <div className="rounded-xl border border-dashed p-4 text-muted-foreground">
      <p className="font-medium text-foreground">Not built yet</p>
      <div className="mt-1 text-sm">{children}</div>
    </div>
  );
}
