import "server-only";
import { timingSafeEqual } from "node:crypto";

/** Bearer CRON_SECRET check for the scheduled job and the push sender. */
export function authorizedJob(request: Request): boolean {
  const secret = process.env.CRON_SECRET;
  const header = request.headers.get("authorization") ?? "";
  if (!secret) return false;
  const expected = Buffer.from(`Bearer ${secret}`);
  const given = Buffer.from(header);
  return given.length === expected.length && timingSafeEqual(given, expected);
}
