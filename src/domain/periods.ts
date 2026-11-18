// Month states (accounting model §9): open → review → finalized, and back.

export type PeriodStatus = "open" | "review" | "finalized";
export type PeriodAction =
  | "start_review"
  | "back_to_open"
  | "finalize"
  | "reopen";

export type TransitionContext = {
  isAdmin: boolean;
  /** For finalize: how many blocking problems the final statement still has. */
  blockingIssues?: number;
  /** For reopen: this is the most recent finalized month… */
  isLatestFinalized?: boolean;
  /** …and the month after it isn't finalized yet. */
  nextPeriodFinalized?: boolean;
};

export type TransitionResult =
  | { ok: true; status: PeriodStatus }
  | { ok: false; reason: string };

const MOVES: Record<PeriodAction, { from: PeriodStatus; to: PeriodStatus }> = {
  start_review: { from: "open", to: "review" },
  back_to_open: { from: "review", to: "open" },
  finalize: { from: "review", to: "finalized" },
  reopen: { from: "finalized", to: "review" },
};

export function transition(
  status: PeriodStatus,
  action: PeriodAction,
  ctx: TransitionContext,
): TransitionResult {
  const move = MOVES[action];
  if (!ctx.isAdmin)
    return { ok: false, reason: "Only an admin can change a month's state." };
  if (status !== move.from) {
    return {
      ok: false,
      reason: `A month that is ${status} can't be moved to ${move.to} that way.`,
    };
  }
  if (action === "finalize" && (ctx.blockingIssues ?? 0) > 0) {
    return {
      ok: false,
      reason: "Fix the problems listed in the review before finalizing.",
    };
  }
  if (
    action === "reopen" &&
    (!ctx.isLatestFinalized || ctx.nextPeriodFinalized)
  ) {
    return {
      ok: false,
      reason:
        "Only the most recent finalized month can be reopened, while the month after it is still open.",
    };
  }
  return { ok: true, status: move.to };
}

/** Records in a finalized month are read-only (the database enforces it too). */
export const canChangeRecords = (status: PeriodStatus) =>
  status !== "finalized";
