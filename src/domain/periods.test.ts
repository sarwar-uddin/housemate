import { describe, expect, it } from "vitest";
import { canChangeRecords, transition } from "./periods";

const admin = { isAdmin: true };

describe("month states", () => {
  it("open → review → finalized", () => {
    expect(transition("open", "start_review", admin)).toEqual({
      ok: true,
      status: "review",
    });
    expect(
      transition("review", "finalize", { ...admin, blockingIssues: 0 }),
    ).toEqual({
      ok: true,
      status: "finalized",
    });
  });

  it("finalizing is blocked while problems remain", () => {
    expect(
      transition("review", "finalize", { ...admin, blockingIssues: 2 }).ok,
    ).toBe(false);
  });

  it("an open month can't skip review", () => {
    expect(
      transition("open", "finalize", { ...admin, blockingIssues: 0 }).ok,
    ).toBe(false);
  });

  it("only admins change month states", () => {
    expect(transition("open", "start_review", { isAdmin: false })).toEqual({
      ok: false,
      reason: "Only an admin can change a month's state.",
    });
  });

  it("reopening: only the latest finalized month, while the next is still open", () => {
    expect(
      transition("finalized", "reopen", {
        ...admin,
        isLatestFinalized: true,
        nextPeriodFinalized: false,
      }),
    ).toEqual({
      ok: true,
      status: "review",
    });
    expect(
      transition("finalized", "reopen", { ...admin, isLatestFinalized: false })
        .ok,
    ).toBe(false);
    expect(
      transition("finalized", "reopen", {
        ...admin,
        isLatestFinalized: true,
        nextPeriodFinalized: true,
      }).ok,
    ).toBe(false);
  });

  it("records are frozen only once finalized", () => {
    expect([
      canChangeRecords("open"),
      canChangeRecords("review"),
      canChangeRecords("finalized"),
    ]).toEqual([true, true, false]);
  });
});
