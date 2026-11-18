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

const MS_PER_DAY = 86_400_000;
const toUtc = (date: string) =>
  Date.UTC(
    Number(date.slice(0, 4)),
    Number(date.slice(5, 7)) - 1,
    Number(date.slice(8, 10)),
  );
const fromUtc = (ms: number) => new Date(ms).toISOString().slice(0, 10);

export function addDays(date: string, days: number): string {
  if (!isValidDate(date)) throw new RangeError(`Not a date: ${date}`);
  return fromUtc(toUtc(date) + days * MS_PER_DAY);
}

export function addMonths(month: string, months: number): string {
  const y = Number(month.slice(0, 4));
  const m = Number(month.slice(5, 7)) - 1 + months;
  const year = y + Math.floor(m / 12);
  const mm = ((m % 12) + 12) % 12;
  return `${year}-${String(mm + 1).padStart(2, "0")}-01`;
}

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];
const MONTHS_LONG = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

/** 0 = Sunday … 6 = Saturday */
export function weekday(date: string): number {
  return new Date(toUtc(date)).getUTCDay();
}

/** "Wed 18 Nov". Spelled out in code: phones' Intl data differ. */
export function dayLabel(date: string): string {
  return `${WEEKDAYS[weekday(date)]} ${Number(date.slice(8, 10))} ${MONTHS[Number(date.slice(5, 7)) - 1]}`;
}

/** "November 2026" */
export function monthLabel(month: string): string {
  return `${MONTHS_LONG[Number(month.slice(5, 7)) - 1]} ${month.slice(0, 4)}`;
}

/** Today's date in Dhaka, whatever timezone the server runs in. */
export function todayInDhaka(now: Date = new Date()): string {
  // Bangladesh is UTC+6 all year (no daylight saving).
  return fromUtc(now.getTime() + 6 * 60 * 60 * 1000);
}

/** "18 Nov, 21:40" in Dhaka time, from a timestamp. */
export function dhakaDateTime(iso: string): string {
  const shifted = new Date(
    new Date(iso).getTime() + 6 * 60 * 60 * 1000,
  ).toISOString();
  return `${Number(shifted.slice(8, 10))} ${MONTHS[Number(shifted.slice(5, 7)) - 1]}, ${shifted.slice(11, 16)}`;
}
