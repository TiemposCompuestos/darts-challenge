export type ThrowSource = () => number;

export function randomThrow(): number {
  return 1 + Math.floor(Math.random() * 20);
}

// mulberry32: small, fast, and deterministic for a given 32-bit seed.
export function createSeededThrow(seed: number): ThrowSource {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    const unit = ((value ^ (value >>> 14)) >>> 0) / 4294967296;
    return 1 + Math.floor(unit * 20);
  };
}
