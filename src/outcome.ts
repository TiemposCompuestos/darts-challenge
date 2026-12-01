import type { Outcome } from "./types";

export function outcomeAgainst(houseScore: number, score: number): Outcome {
  return score > houseScore ? "win" : "loss";
}
