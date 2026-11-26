import Link from "next/link";
import { Suspense } from "react";
import { InstallButton } from "@/components/install-button";
import { Loading, Page } from "@/components/page";
import { SignOutButton } from "@/components/sign-out-button";
import { SubmitButton } from "@/components/submit-button";
import { ThemeControl } from "@/components/theme-control";
import { revokeInvitation } from "@/modules/households/actions";
import { InviteForm } from "@/modules/households/components/invite-form";
import { MemberActions } from "@/modules/households/components/member-actions";
import {
  getHouseholdPeople,
  requireMembership,
} from "@/modules/households/queries";

export default function HousePage() {
  return (
    <Page title="House">
      <Suspense fallback={<Loading />}>
        <House />
      </Suspense>
    </Page>
  );
}

function Badge({ children }: { children: React.ReactNode }) {
  return (
    <span className="rounded-full border px-2 py-0.5 text-xs text-muted-foreground">
      {children}
    </span>
  );
}

async function House() {
  const me = await requireMembership();
  const { people, pending } = await getHouseholdPeople(me.householdId);
  const isAdmin = me.role === "admin";
  const active = people.filter((p) => p.status === "active");
  const former = people.filter((p) => p.status === "left");

  return (
    <>
      <section className="flex flex-col gap-1">
        <h2 className="text-lg font-medium">{me.householdName}</h2>
        <p className="text-sm text-muted-foreground">
          You are {me.displayName}
          {isAdmin ? ", an admin" : ""}
          {me.isManager ? ", and the Manager (you keep the fund)" : ""}.
        </p>
      </section>

      <section className="flex flex-col gap-3" aria-labelledby="people">
        <h2 id="people" className="font-medium">
          People
        </h2>
        <ul className="flex flex-col divide-y rounded-xl border">
          {active.map((p) => (
            <li key={p.id} className="flex flex-col gap-3 p-4">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-medium">{p.displayName}</span>
                {p.id === me.memberId && <Badge>You</Badge>}
                {p.role === "admin" && <Badge>Admin</Badge>}
                {p.isManager && <Badge>Manager</Badge>}
              </div>
              {isAdmin && (
                <MemberActions
                  member={p}
                  householdId={me.householdId}
                  isMe={p.id === me.memberId}
                />
              )}
            </li>
          ))}
        </ul>
      </section>

      {isAdmin && pending.length > 0 && (
        <section className="flex flex-col gap-3" aria-labelledby="pending">
          <h2 id="pending" className="font-medium">
            Waiting to join
          </h2>
          <ul className="flex flex-col divide-y rounded-xl border">
            {pending.map((inv) => (
              <li
                key={inv.id}
                className="flex items-center justify-between gap-3 p-4"
              >
                <div className="min-w-0">
                  <p className="font-medium">{inv.displayName}</p>
                  <p className="truncate text-sm text-muted-foreground">
                    {inv.email}
                  </p>
                </div>
                <form action={revokeInvitation}>
                  <input type="hidden" name="invitationId" value={inv.id} />
                  <SubmitButton variant="ghost" size="sm" busy="Cancelling…">
                    Cancel
                  </SubmitButton>
                </form>
              </li>
            ))}
          </ul>
        </section>
      )}

      {isAdmin && <InviteForm householdId={me.householdId} />}

      {former.length > 0 && (
        <section className="flex flex-col gap-2">
          <h2 className="font-medium">Former members</h2>
          <p className="text-sm text-muted-foreground">
            {former.map((p) => p.displayName).join(", ")}. Their past records
            stay as they were.
          </p>
        </section>
      )}

      <Link
        href="/activity"
        className="flex h-11 items-center justify-between rounded-lg border px-4 text-base"
      >
        <span>Activity</span>
        <span className="text-sm text-muted-foreground">
          everything that changed
        </span>
      </Link>

      <section className="flex flex-col gap-3" aria-labelledby="app-settings">
        <h2 id="app-settings" className="font-medium">
          This phone
        </h2>
        <ThemeControl />
        <InstallButton />
      </section>

      <SignOutButton />
    </>
  );
}
