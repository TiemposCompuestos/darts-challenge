export function planStakes(openingBalance: number, roundCount: number): number[] {
  const baseStake = Math.floor(openingBalance / roundCount);
  const plan = Array<number>(roundCount).fill(baseStake);
  plan[roundCount - 1] += openingBalance % roundCount;
  return plan;
}
