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
  picture: "Pictures (made by Cloudflare, not Claude)",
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

/** Pictures a DM can make per day. One costs about $0.0006; Cloudflare's free allowance covers ~150 a day. */
export const PICTURES_PER_DAY = 25;
/** What one 1024px FLUX schnell picture costs on Cloudflare Workers AI (4 tiles + 4 steps), in dollars. */
export const PICTURE_COST_USD = 0.00064;

/** How the picture is framed: a head-and-shoulders portrait, a full-body figure, or a wide scene for banners. */
export const PICTURE_SHAPES = { portrait: "Portrait", body: "Full body", scene: "Wide scene" } as const;
export type PictureShape = keyof typeof PICTURE_SHAPES;

const FRAMING: Record<PictureShape, string> = {
  portrait: "close-up portrait (head and shoulders for a person or creature, the whole object for an item), plain dark teal background",
  body: "full-body figure standing, whole body visible from head to feet, simple atmospheric background",
  scene: "wide establishing shot of the whole scene, environment art, panoramic composition with the main subject in the middle band, no close-up faces",
};

/** The words sent to the picture model: the DM's subject in a painted fantasy style, framed as asked. */
export function picturePrompt(subject: string, shape: PictureShape = "portrait"): string {
  const s = subject.replace(/\s+/g, " ").trim().slice(0, 300);
  const kind = shape === "scene" ? "tabletop roleplaying game environment art" : "tabletop roleplaying game character art";
  return `Painted fantasy illustration of ${s}, ${kind}, detailed digital painting, dramatic lighting, ${FRAMING[shape]}, no text, no border`;
}

/** The request body for FLUX schnell. Cloudflare rejects fields it doesn't list (a "seed" got a 400 on Dec 6), so only these. */
export function pictureBody(subject: string, shape: PictureShape = "portrait"): { prompt: string; steps: number } {
  return { prompt: picturePrompt(subject, shape), steps: 4 };
}

/** The shape a lore page's banner starts with: places get a wide scene, people a portrait. */
export function defaultShape(type: string): PictureShape {
  if (["npc", "pc", "character", "deity"].includes(type)) return "portrait";
  if (["creature", "monster"].includes(type)) return "body";
  return "scene";
}

/** The base64 picture from a Cloudflare Workers AI answer, or null. */
export function pictureFromReply(body: unknown): string | null {
  const b = body as { result?: { image?: unknown }; image?: unknown } | null;
  const img = b?.result?.image ?? b?.image;
  return typeof img === "string" && /^[A-Za-z0-9+/=]{100,}$/.test(img) ? img : null;
}

/** Start of today in UTC, for the daily picture limit. */
export function dayStart(now = new Date()) {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())).toISOString();
}

/** Width and height from a JPEG's frame header, or null if it isn't a JPEG we can read. */
export function jpegSize(b: Uint8Array): { width: number; height: number } | null {
  if (b[0] !== 0xff || b[1] !== 0xd8) return null;
  let i = 2;
  while (i + 9 < b.length) {
    if (b[i] !== 0xff) return null;
    const m = b[i + 1];
    const len = (b[i + 2] << 8) | b[i + 3];
    // SOF0..SOF15 carry the size, except DHT (c4), JPG (c8) and DAC (cc).
    if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) {
      const height = (b[i + 5] << 8) | b[i + 6];
      const width = (b[i + 7] << 8) | b[i + 8];
      return width && height ? { width, height } : null;
    }
    i += 2 + len;
  }
  return null;
}

/** The Assets name of an AI picture: the first words of what was asked for, plus "(AI)". */
export function aiPictureName(subject: string): string {
  const s = subject.replace(/\s+/g, " ").trim();
  const short = s.length > 60 ? `${s.slice(0, 60).replace(/[ ,.;:]+\S*$/, "")}…` : s;
  return `${short.charAt(0).toUpperCase()}${short.slice(1)} (AI)`;
}
