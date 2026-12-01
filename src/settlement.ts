import type { Outcome } from "./types";

export interface SettlementRecord {
  stake: number;
  outcome: Outcome;
  balance: number;
}

export function settleWager(
  balance: number,
  stake: number,
  outcome: Outcome,
): { balance: number; record: SettlementRecord } {
  const nextBalance = outcome === "win" ? balance + stake : balance - stake;
  return { balance: nextBalance, record: { stake, outcome, balance: nextBalance } };
}
