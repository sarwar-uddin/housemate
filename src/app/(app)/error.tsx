"use client";

import { Page } from "@/components/page";
import { Button } from "@/components/ui/button";
import { failureMessage } from "@/lib/safe-action";

// Any screen that fails to load or save in a way the form couldn't catch.
export default function AppError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <Page title="Something went wrong">
      <p role="alert">
        {failureMessage(error, "This screen couldn't load or finish saving.")}
      </p>
      <div className="flex gap-2">
        <Button onClick={() => reset()} className="flex-1">
          Try again
        </Button>
        <Button
          variant="outline"
          onClick={() => window.location.reload()}
          className="flex-1"
        >
          Reload
        </Button>
      </div>
    </Page>
  );
}
