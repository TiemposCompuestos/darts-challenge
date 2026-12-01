import type { FinalBalance, Round } from "./types";

export function assembleHistory(rounds: Round[]): { rounds: Round[]; finalBalances: FinalBalance[] } {
  const finalBalances: FinalBalance[] = rounds.at(-1)!.players.map(({ playerId, balance }) => ({
    playerId,
    balance,
  }));
  return { rounds, finalBalances };
}
