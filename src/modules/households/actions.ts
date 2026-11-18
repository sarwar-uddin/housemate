"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { friendlyError } from "@/lib/errors";
import { createClient } from "@/lib/supabase/server";
import { getCurrentUser } from "@/modules/auth/session";
import {
  createHouseholdSchema,
  idSchema,
  inviteSchema,
  roleSchema,
} from "./schemas";

export type FormState = { error?: string; message?: string };

function firstIssue(error: { issues: { message: string }[] }): string {
  return error.issues[0]?.message ?? "Please check the details and try again.";
}

// Every action re-checks the session itself (never trusts the page that called
// it), and writes as the signed-in user so RLS and the database rules apply.

export async function createHousehold(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  await getCurrentUser();
  const parsed = createHouseholdSchema.safeParse({
    householdName: formData.get("householdName"),
    myName: formData.get("myName"),
  });
  if (!parsed.success) return { error: firstIssue(parsed.error) };

  const supabase = await createClient();
  const { error } = await supabase.rpc("create_household", {
    p_name: parsed.data.householdName,
    p_my_name: parsed.data.myName,
  });
  if (error) return { error: friendlyError(error) };
  redirect("/house");
}

export async function acceptInvitation(formData: FormData): Promise<void> {
  await getCurrentUser();
  const id = idSchema.parse(formData.get("invitationId"));
  const supabase = await createClient();
  const { error } = await supabase.rpc("accept_invitation", {
    p_invitation_id: id,
  });
  if (error)
    redirect(`/welcome?error=${encodeURIComponent(friendlyError(error))}`);
  redirect("/house");
}

export async function inviteMember(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  await getCurrentUser();
  const parsed = inviteSchema.safeParse({
    householdId: formData.get("householdId"),
    displayName: formData.get("displayName"),
    email: formData.get("email"),
  });
  if (!parsed.success) return { error: firstIssue(parsed.error) };

  const supabase = await createClient();
  const { error } = await supabase.rpc("invite_member", {
    p_household_id: parsed.data.householdId,
    p_display_name: parsed.data.displayName,
    p_email: parsed.data.email,
  });
  if (error) {
    if (error.code === "23505") {
      return { error: "That email already has a pending invitation." };
    }
    return { error: friendlyError(error) };
  }
  revalidatePath("/house");
  return {
    message: `Invited ${parsed.data.displayName}. They can now sign in with ${parsed.data.email}.`,
  };
}

export async function revokeInvitation(formData: FormData): Promise<void> {
  await getCurrentUser();
  const id = idSchema.parse(formData.get("invitationId"));
  const supabase = await createClient();
  const { error } = await supabase.rpc("revoke_invitation", {
    p_invitation_id: id,
  });
  if (error) throw new Error(friendlyError(error));
  revalidatePath("/house");
}

/** For small row buttons: returns an error message instead of throwing. */
export async function setRole(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  await getCurrentUser();
  const parsed = roleSchema.safeParse({
    memberId: formData.get("memberId"),
    role: formData.get("role"),
  });
  if (!parsed.success) return { error: firstIssue(parsed.error) };
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("household_members")
    .update({ role: parsed.data.role })
    .eq("id", parsed.data.memberId)
    .select("id");
  if (error) return { error: friendlyError(error) };
  if (!data.length) return { error: "You don't have permission to do that." };
  revalidatePath("/house");
  return {};
}

export async function setManager(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  await getCurrentUser();
  const memberId = idSchema.safeParse(formData.get("memberId"));
  const householdId = idSchema.safeParse(formData.get("householdId"));
  if (!memberId.success || !householdId.success) {
    return { error: "Please check the details and try again." };
  }
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("households")
    .update({ fund_keeper_member_id: memberId.data })
    .eq("id", householdId.data)
    .select("id");
  if (error) return { error: friendlyError(error) };
  if (!data.length) return { error: "Only an admin can choose the Manager." };
  revalidatePath("/house");
  return {};
}

export async function removeMember(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  await getCurrentUser();
  const memberId = idSchema.safeParse(formData.get("memberId"));
  if (!memberId.success)
    return { error: "Please check the details and try again." };
  const supabase = await createClient();
  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Dhaka",
  }).format(new Date());
  const { data, error } = await supabase
    .from("household_members")
    .update({ status: "left", left_on: today })
    .eq("id", memberId.data)
    .eq("status", "active")
    .select("id");
  if (error) return { error: friendlyError(error) };
  if (!data.length) return { error: "You don't have permission to do that." };
  revalidatePath("/house");
  return {};
}
