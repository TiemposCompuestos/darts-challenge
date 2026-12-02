import type { RequestLogger } from "./logging";

export type Outcome = "win" | "loss";

export interface Player {
  playerId: string;
  openingBalance: number;
}

export interface FinalBalance {
  playerId: string;
  balance: number;
}

export interface GameServerOptions {
  players?: Player[];
  nextThrow?: () => number;
  seed?: number;
  databasePath?: string;
  logger?: RequestLogger;
}

export interface RoundPlayer {
  playerId: string;
  score: number;
  stake: number;
  outcome: Outcome;
  balance: number;
}

export interface Round {
  roundNumber: number;
  houseScore: number;
  players: RoundPlayer[];
}

export interface RunConfig {
  roundCount: number;
  manipulate: boolean;
}
