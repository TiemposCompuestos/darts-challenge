import type { RunConfig } from "./types";

export const INVALID_JSON = "Send the run settings as valid JSON.";

export type RunConfigResult =
  | { ok: true; config: RunConfig }
  | { ok: false; error: string };

export function readRunConfig(raw: string, limit: number): RunConfigResult {
  let config: unknown;
  try {
    config = JSON.parse(raw);
  } catch {
    return { ok: false, error: INVALID_JSON };
  }
  if (!config || typeof config !== "object" || Array.isArray(config)) {
    return { ok: false, error: "Run settings must be a JSON object." };
  }
  const { roundCount, manipulate } = config as {
    roundCount?: unknown;
    manipulate?: unknown;
  };
  if (typeof roundCount !== "number" || !Number.isInteger(roundCount) || roundCount < 1 || roundCount > limit) {
    return { ok: false, error: `Round count must be a whole number from 1 to ${limit}.` };
  }
  if (typeof manipulate !== "boolean") {
    return { ok: false, error: "Manipulate must be true or false." };
  }
  return { ok: true, config: { roundCount, manipulate } };
}
