import Link from "next/link";
import { Suspense } from "react";
import { Loading, Page } from "@/components/page";
import { dhakaDateTime } from "@/domain/dates";
import { getActivity } from "@/modules/activity/queries";
import { requireMembership } from "@/modules/households/queries";

export default function ActivityPage({ searchParams }: PageProps<"/activity">) {
  return (
    <Page title="Activity">
      <Suspense fallback={<Loading />}>
        <Activity searchParams={searchParams} />
      </Suspense>
    </Page>
  );
}

async function Activity({
  searchParams,
}: Pick<PageProps<"/activity">, "searchParams">) {
  const me = await requireMembership();
  const { before } = await searchParams;
  const cursor =
    typeof before === "string" && /^\d+$/.test(before)
      ? Number(before)
      : undefined;
  const { items, more } = await getActivity(me.householdId, { before: cursor });
  const last = items.at(-1);

  return (
    <>
      <p className="text-muted-foreground">
        Everything anyone has added or changed, newest first. Nothing can be
        edited or removed from this list.
      </p>
      {items.length === 0 && (
        <p className="text-muted-foreground">Nothing yet.</p>
      )}
      <ol className="flex flex-col divide-y rounded-xl border">
        {items.map((item) => (
          <li key={item.id} className="flex flex-col gap-1 p-4">
            <span>{item.summary}</span>
            <time
              dateTime={item.createdAt}
              className="text-xs text-muted-foreground"
            >
              {dhakaDateTime(item.createdAt)}
            </time>
          </li>
        ))}
      </ol>
      {more && last && (
        <Link
          href={`/activity?before=${last.id}`}
          className="flex h-11 items-center justify-center rounded-lg border"
        >
          Older
        </Link>
      )}
    </>
  );
}
