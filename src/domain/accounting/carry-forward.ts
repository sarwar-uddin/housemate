import type { OpeningBalance, PeriodStatement } from "./types";

/**
 * Next month's starting point from this month's finalized statement (§5 of the
 * brief, §7 of the accounting model). Only balances move forward, never the
 * expenses behind them, so nothing is counted twice.
 */
export function carryForward(statement: PeriodStatement): {
  opening: OpeningBalance[];
  fundCashOpening: number;
} {
  return {
    opening: statement.lines.map((l) => ({
      memberId: l.memberId,
      amount: l.closing,
      origins: l.origins.map((o) => ({ ...o })),
    })),
    fundCashOpening: statement.fund.closing,
  };
}
