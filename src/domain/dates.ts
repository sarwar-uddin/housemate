// Calendar dates as "YYYY-MM-DD" strings: a day in Dhaka, no time, no timezone
// arithmetic. Only UTC is used internally, so results never depend on where the
// code runs.

const DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

export function isValidDate(value: string): boolean {
  const m = DATE.exec(value);
  if (!m) return false;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const date = new Date(Date.UTC(y, mo - 1, d));
  return (
    date.getUTCFullYear() === y &&
    date.getUTCMonth() === mo - 1 &&
    date.getUTCDate() === d
  );
}

/** "2026-11-18" → "2026-11-01" */
export function monthOf(date: string): string {
  if (!isValidDate(date)) throw new RangeError(`Not a date: ${date}`);
  return `${date.slice(0, 7)}-01`;
}

/** Every day of the month that `month` ("YYYY-MM-01") starts. */
export function daysInMonth(month: string): string[] {
  if (!isValidDate(month) || !month.endsWith("-01")) {
    throw new RangeError(`Not the first day of a month: ${month}`);
  }
  const y = Number(month.slice(0, 4));
  const m = Number(month.slice(5, 7));
  const count = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return Array.from(
    { length: count },
    (_, i) => `${month.slice(0, 8)}${String(i + 1).padStart(2, "0")}`,
  );
}
