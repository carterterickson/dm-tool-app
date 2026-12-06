// AI settings that are pure, so they are unit-tested. The server module (client.ts)
// reads the environment through these.

export const AI_FEATURES = {
  ask: "Ask your campaign",
  brainstorm: "Brainstorm and flavor text",
  monster: "Monster drafts",
  reminders: "Smart reminders",
  recap: "Recap from a transcript",
  prep: "Prep step suggestions",
  zero: "Session zero help",
} as const;
export type AiFeature = keyof typeof AI_FEATURES;

export const DEFAULT_MODEL = "claude-opus-5-5";

/** Dollars per million tokens. Cache writes cost 1.25x input, cache reads 0.1x. */
const PRICES: Record<string, { input: number; output: number }> = {
  "claude-opus-5-5": { input: 4, output: 20 },
  "claude-sonnet-5-5": { input: 2, output: 10 },
  "claude-haiku-5-5": { input: 0.1, output: 0.5 },
  "claude-opus-4-8": { input: 5, output: 25 },
};

export type TokenUse = {
  input_tokens: number;
  output_tokens: number;
  cache_creation_input_tokens?: number | null;
  cache_read_input_tokens?: number | null;
};

/** What one call cost in US dollars. Unknown models are priced as Opus 5.5 so the meter never under-counts. */
export function costUsd(model: string, use: TokenUse): number {
  const p = PRICES[model] ?? PRICES[DEFAULT_MODEL];
  const write = use.cache_creation_input_tokens ?? 0;
  const read = use.cache_read_input_tokens ?? 0;
  const dollars = (use.input_tokens * p.input + write * p.input * 1.25 + read * p.input * 0.1 + use.output_tokens * p.output) / 1_000_000;
  return Math.round(dollars * 1_000_000) / 1_000_000;
}

export type AiEnv = { ANTHROPIC_API_KEY?: string; AI_ENABLED?: string; AI_MODEL?: string; AI_MONTHLY_CAP_USD?: string };

export type AiStatus =
  | { on: true; model: string; cap: number }
  | { on: false; reason: "no-key" | "switched-off"; model: string; cap: number };

/**
 * AI is on when the server has an Anthropic key and AI_ENABLED isn't "off".
 * The monthly cap is a hard stop in dollars (default $15).
 */
export function aiStatus(env: AiEnv): AiStatus {
  const model = env.AI_MODEL?.trim() || DEFAULT_MODEL;
  const capRaw = Number(env.AI_MONTHLY_CAP_USD);
  const cap = Number.isFinite(capRaw) && capRaw > 0 ? capRaw : 15;
  if (!env.ANTHROPIC_API_KEY?.trim()) return { on: false, reason: "no-key", model, cap };
  if (["off", "0", "false", "no"].includes((env.AI_ENABLED ?? "").trim().toLowerCase())) return { on: false, reason: "switched-off", model, cap };
  return { on: true, model, cap };
}

/** The spending limit for this month: Carter's own setting, never above the server cap. */
export function monthlyLimit(cap: number, mine: number | null | undefined) {
  return mine && mine > 0 ? Math.min(mine, cap) : cap;
}

/** Soft warning at 80% of the limit; hard stop at 100%. */
export function budgetState(spent: number, limit: number): "ok" | "warn" | "stop" {
  if (spent >= limit) return "stop";
  if (spent >= limit * 0.8) return "warn";
  return "ok";
}

/** First day of this month in UTC, for the meter. */
export function monthStart(now = new Date()) {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)).toISOString();
}
