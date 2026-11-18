import "server-only";
import { redirect } from "next/navigation";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { getCurrentUser } from "@/modules/auth/session";

export type Membership = {
  memberId: string;
  role: "admin" | "member";
  displayName: string;
  householdId: string;
  householdName: string;
  isManager: boolean;
};

/**
 * The signed-in person's household. One household per person for now; if they
 * ever belong to several, the earliest joined is used (a switcher can come later).
 */
export const getMembership = cache(async (): Promise<Membership | null> => {
  const user = await getCurrentUser();
  const supabase = await createClient();
  const { data: member, error } = await supabase
    .from("household_members")
    .select("id, role, display_name, household_id")
    .eq("user_id", user.id)
    .eq("status", "active")
    .order("joined_on")
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  if (!member) return null;

  const { data: household, error: hError } = await supabase
    .from("households")
    .select("id, name, fund_keeper_member_id")
    .eq("id", member.household_id)
    .single();
  if (hError) throw hError;

  return {
    memberId: member.id,
    role: member.role,
    displayName: member.display_name,
    householdId: household.id,
    householdName: household.name,
    isManager: household.fund_keeper_member_id === member.id,
  };
});

export type HouseholdMember = {
  id: string;
  displayName: string;
  role: "admin" | "member";
  status: "invited" | "active" | "left";
  isManager: boolean;
};

export type PendingInvitation = {
  id: string;
  email: string;
  displayName: string;
  expiresAt: string;
};

export async function getHouseholdPeople(householdId: string) {
  const supabase = await createClient();
  const [members, household, invitations] = await Promise.all([
    supabase
      .from("household_members")
      .select("id, display_name, role, status")
      .eq("household_id", householdId)
      .order("sort_order"),
    supabase
      .from("households")
      .select("fund_keeper_member_id")
      .eq("id", householdId)
      .single(),
    // RLS returns rows only to admins (and the invited person themselves)
    supabase
      .from("invitations")
      .select("id, email, expires_at, member_id")
      .eq("household_id", householdId)
      .is("accepted_at", null)
      .is("revoked_at", null)
      .gt("expires_at", new Date().toISOString())
      .order("created_at"),
  ]);
  if (members.error) throw members.error;
  if (household.error) throw household.error;
  if (invitations.error) throw invitations.error;

  const people: HouseholdMember[] = members.data.map((m) => ({
    id: m.id,
    displayName: m.display_name,
    role: m.role,
    status: m.status,
    isManager: household.data.fund_keeper_member_id === m.id,
  }));
  const names = new Map(people.map((p) => [p.id, p.displayName]));
  const pending: PendingInvitation[] = invitations.data.map((i) => ({
    id: i.id,
    email: i.email,
    displayName: names.get(i.member_id) ?? "",
    expiresAt: i.expires_at,
  }));
  return { people, pending };
}

export async function getWelcomeState() {
  const user = await getCurrentUser();
  const supabase = await createClient();
  const [invitations, canCreate] = await Promise.all([
    supabase.rpc("my_invitations"),
    supabase.rpc("can_create_household"),
  ]);
  if (invitations.error) throw invitations.error;
  if (canCreate.error) throw canCreate.error;
  return {
    email: user.email,
    invitations: invitations.data,
    canCreate: canCreate.data,
  };
}

/** For screens that need a household: sends people without one to /welcome. */
export async function requireMembership(): Promise<Membership> {
  const membership = await getMembership();
  if (!membership) redirect("/welcome");
  return membership;
}
