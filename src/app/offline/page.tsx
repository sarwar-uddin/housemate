import { WifiOff } from "lucide-react";
import { Page } from "@/components/page";
import { RetryButton } from "./retry-button";

// Served by the service worker when a page can't load. Static: no household data.
export default function OfflinePage() {
  return (
    <Page title="You're offline">
      <WifiOff aria-hidden className="size-10 text-muted-foreground" />
      <p className="text-muted-foreground">
        Housemate needs an internet connection to show balances and records, so
        everyone always sees the same, up-to-date numbers.
      </p>
      <RetryButton />
    </Page>
  );
}
