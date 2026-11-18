// Meal counting rules shared by the meal screens and the accounting engine,
// so "units" and "missing days" can never mean two different things.

export type MealRecord = {
  memberId: string;
  date: string;
  personal: number;
  guests: number;
};

/** Personal meals plus guests hosted: what the meal pool is shared by. */
export const unitsOf = (r: Pick<MealRecord, "personal" | "guests">) =>
  r.personal + r.guests;

/**
 * Days each person has no record for. A missing record is NOT a zero day
 * (accounting model §3.3). `days` should already be limited to the days that
 * are expected (e.g. up to today).
 */
export function missingDays(
  days: readonly string[],
  memberIds: readonly string[],
  records: readonly Pick<MealRecord, "memberId" | "date">[],
): Map<string, string[]> {
  const recorded = new Set(records.map((r) => `${r.memberId}|${r.date}`));
  return new Map(
    memberIds.map((id) => [
      id,
      days.filter((d) => !recorded.has(`${id}|${d}`)),
    ]),
  );
}

export type DaySummary = {
  date: string;
  /** null when nobody has recorded anything that day */
  units: number | null;
  /** people expected that day who have no record */
  missing: string[];
  expected: boolean;
};

export type PersonSummary = {
  memberId: string;
  personal: number;
  guests: number;
  units: number;
  recordedDays: number;
  missingDays: string[];
};

export function monthSummary({
  days,
  memberIds,
  records,
  lastExpectedDay,
  firstExpectedDay = "0000-01-01",
}: {
  days: readonly string[];
  memberIds: readonly string[];
  records: readonly MealRecord[];
  /** usually today; later days aren't flagged as missing */
  lastExpectedDay: string;
  /** the household's first day in the app; earlier days aren't expected */
  firstExpectedDay?: string;
}): { days: DaySummary[]; people: PersonSummary[]; totalUnits: number } {
  const isExpected = (d: string) =>
    d >= firstExpectedDay && d <= lastExpectedDay;
  const expected = days.filter(isExpected);
  const missing = missingDays(expected, memberIds, records);

  const byDay = days.map((date): DaySummary => {
    const that = records.filter((r) => r.date === date);
    return {
      date,
      units: that.length ? that.reduce((t, r) => t + unitsOf(r), 0) : null,
      missing: isExpected(date)
        ? memberIds.filter((id) => missing.get(id)?.includes(date))
        : [],
      expected: isExpected(date),
    };
  });

  const people = memberIds.map((memberId): PersonSummary => {
    const mine = records.filter((r) => r.memberId === memberId);
    const personal = mine.reduce((t, r) => t + r.personal, 0);
    const guests = mine.reduce((t, r) => t + r.guests, 0);
    return {
      memberId,
      personal,
      guests,
      units: personal + guests,
      recordedDays: mine.length,
      missingDays: missing.get(memberId) ?? [],
    };
  });

  return {
    days: byDay,
    people,
    totalUnits: records.reduce((t, r) => t + unitsOf(r), 0),
  };
}
