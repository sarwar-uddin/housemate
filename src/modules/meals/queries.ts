import "server-only";
import { addMonths, monthOf, todayInDhaka } from "@/domain/dates";
import { createClient } from "@/lib/supabase/server";

export type MealEntry = { personal: number; guests: number };
export type MealPerson = { id: string; name: string; entry: MealEntry | null };

async function people(householdId: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("household_members")
    .select("id, display_name, status")
    .eq("household_id", householdId)
    .neq("status", "invited")
    .order("sort_order");
  if (error) throw error;
  return data;
}

async function periodStatus(householdId: string, month: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("accounting_periods")
    .select("status")
    .eq("household_id", householdId)
    .eq("month", month)
    .maybeSingle();
  if (error) throw error;
  return data?.status ?? "open";
}

/** Everyone currently living here, plus anyone who left but has a record that day. */
export async function getMealDay(householdId: string, date: string) {
  const supabase = await createClient();
  const [members, entries, status] = await Promise.all([
    people(householdId),
    supabase
      .from("meal_entries")
      .select("member_id, personal, guests")
      .eq("household_id", householdId)
      .eq("meal_date", date),
    periodStatus(householdId, monthOf(date)),
  ]);
  if (entries.error) throw entries.error;
  const byMember = new Map(entries.data.map((e) => [e.member_id, e]));
  const list: MealPerson[] = members
    .filter((m) => m.status === "active" || byMember.has(m.id))
    .map((m) => {
      const e = byMember.get(m.id);
      return {
        id: m.id,
        name: m.display_name,
        entry: e ? { personal: e.personal, guests: e.guests } : null,
      };
    });
  return { people: list, locked: status === "finalized" };
}

/** The household's first day in the app (Dhaka date). */
export async function householdStartedOn(householdId: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("households")
    .select("created_at")
    .eq("id", householdId)
    .single();
  if (error) throw error;
  return todayInDhaka(new Date(data.created_at));
}

export async function getMealMonth(householdId: string, month: string) {
  const supabase = await createClient();
  const [members, entries, status, startedOn] = await Promise.all([
    people(householdId),
    supabase
      .from("meal_entries")
      .select("member_id, meal_date, personal, guests")
      .eq("household_id", householdId)
      .gte("meal_date", month)
      .lt("meal_date", addMonths(month, 1)),
    periodStatus(householdId, month),
    householdStartedOn(householdId),
  ]);
  if (entries.error) throw entries.error;
  const withRecords = new Set(entries.data.map((e) => e.member_id));
  return {
    people: members
      .filter((m) => m.status === "active" || withRecords.has(m.id))
      .map((m) => ({
        id: m.id,
        name: m.display_name,
        active: m.status === "active",
      })),
    records: entries.data.map((e) => ({
      memberId: e.member_id,
      date: e.meal_date,
      personal: e.personal,
      guests: e.guests,
    })),
    locked: status === "finalized",
    startedOn,
  };
}
