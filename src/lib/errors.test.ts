import { describe, expect, it } from "vitest";
import { friendlyError } from "./errors";

describe("friendlyError", () => {
  it("passes through the plain-English messages our database rules raise", () => {
    expect(
      friendlyError({
        code: "23514",
        message:
          "November 2026 is finalized. An admin must reopen the month before anything in it can change.",
      }),
    ).toMatch(/^November 2026 is finalized/);
  });

  it("hides raw row-level-security errors", () => {
    expect(
      friendlyError({
        code: "42501",
        message:
          'new row violates row-level security policy for table "expenses"',
      }),
    ).toBe("You don't have permission to do that.");
  });

  it("hides raw constraint errors", () => {
    expect(
      friendlyError({
        code: "23505",
        message:
          'duplicate key value violates unique constraint "invitations_one_pending_per_email"',
      }),
    ).toBe("That already exists.");
    expect(
      friendlyError({
        code: "23514",
        message: 'new row for relation "households" violates check constraint',
      }),
    ).toBe("Please check the details and try again.");
  });

  it("has a fallback when there is no error object", () => {
    expect(friendlyError(null)).toBe("Something went wrong. Please try again.");
  });
});
