// AI settings that are pure, so they are unit-tested. The server module (client.ts)
// reads the environment through these.
import { knownLookSentences } from "@/features/models3d/known-looks";

export const AI_FEATURES = {
  ask: "Ask your campaign",
  brainstorm: "Brainstorm and flavor text",
  monster: "Monster drafts",
  reminders: "Smart reminders",
  recap: "Recap from a transcript",
  prep: "Prep step suggestions",
  zero: "Session zero help",
  worldbuild: "Worldbuild buddy and world rules",
  inbox: "Inbox: read photos of notes",
  picture: "Pictures (Claude describes, Cloudflare paints)",
} as const;
export type AiFeature = keyof typeof AI_FEATURES;

export const DEFAULT_MODEL = "claude-opus-5-5";

/** Dollars per million tokens. Cache writes (5-minute) cost 1.25x input; cache reads have their own price. */
const PRICES: Record<string, { input: number; output: number; read: number }> = {
  "claude-opus-5-5": { input: 4, output: 20, read: 0.2 },
  "claude-sonnet-5-5": { input: 2, output: 10, read: 0.1 },
  "claude-haiku-5-5": { input: 0.1, output: 0.5, read: 0.01 },
  "claude-opus-4-8": { input: 5, output: 25, read: 0.5 },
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
  const dollars = (use.input_tokens * p.input + write * p.input * 1.25 + read * p.read + use.output_tokens * p.output) / 1_000_000;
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
/** Cloudflare's price per 1,000 Neurons past the free 10,000 a day (developers.cloudflare.com/workers-ai/platform/pricing). */
const USD_PER_NEURON = 0.011 / 1000;

/** How the picture is framed: a head-and-shoulders portrait, a full-body figure, or a wide scene for banners. */
export const PICTURE_SHAPES = { portrait: "Portrait", body: "Full body", scene: "Wide scene", map: "Battle map" } as const;
export type PictureShape = keyof typeof PICTURE_SHAPES;

const FRAMING: Record<PictureShape, string> = {
  portrait: "close-up portrait (head and shoulders for a person or creature, the whole object for an item), plain dark teal background",
  body: "full-body figure standing, whole body visible from head to feet, simple atmospheric background",
  scene: "wide establishing shot of the whole scene, environment art, panoramic composition with the main subject in the middle band, no close-up faces",
  map: "top-down orthographic battle map seen from directly above, no perspective, flat even lighting, no grid, no text, no labels",
};

/**
 * The words sent to the picture model: the DM's subject in a painted style, framed as asked.
 * `mood` is the campaign's tone (from its guide), so a horror campaign doesn't get bright heroic art.
 */
export function picturePrompt(subject: string, shape: PictureShape = "portrait", mood = ""): string {
  // Up to 800 characters: the director's description (picture-director.ts) runs longer than a DM's few words.
  const s = subject.replace(/\s+/g, " ").trim().slice(0, 800);
  const m = mood.replace(/\s+/g, " ").trim().slice(0, 100);
  if (shape === "map") return `Battle map of ${s}, tabletop roleplaying game, ${FRAMING.map}, detailed painted textures${m ? `, mood: ${m}` : ""}, no border`;
  const kind = shape === "scene" ? "tabletop roleplaying game environment art" : "tabletop roleplaying game character art";
  // Review #553: a tiefling gets red skin, horns and a tail without the DM typing them.
  const looks = shape === "portrait" ? knownLookSentences(s).join(" ").slice(0, 400) : "";
  return `Painted fantasy illustration of ${s}${looks ? ` (${looks.replace(/\.$/, "")})` : ""}, ${kind}, detailed digital painting, ${m ? `mood: ${m}, ` : ""}dramatic lighting, ${FRAMING[shape]}, no text, no border`;
}

/**
 * The Cloudflare picture models the app can use. FLUX.2 klein 4B (Jan 2026) is the default: sharper than
 * FLUX.1 schnell, still inside the free daily allowance (about 100-200 Neurons a picture of 10,000 a day),
 * and it takes a width and height, so a wide scene is painted wide instead of cut out of a square.
 * CLOUDFLARE_IMAGE_MODEL=flux-1-schnell switches back.
 */
export const PICTURE_MODELS = {
  "flux-2-klein-4b": { id: "@cf/black-forest-labs/flux-2-klein-4b", label: "FLUX.2 klein", multipart: true, sized: true },
  "flux-1-schnell": { id: "@cf/black-forest-labs/flux-1-schnell", label: "FLUX.1 schnell", multipart: false, sized: false },
} as const;
export type PictureModel = keyof typeof PICTURE_MODELS;
export const DEFAULT_PICTURE_MODEL: PictureModel = "flux-2-klein-4b";

/** The model named in CLOUDFLARE_IMAGE_MODEL, or the default. */
export function pictureModel(name = process.env.CLOUDFLARE_IMAGE_MODEL): PictureModel {
  const n = (name ?? "").trim();
  return Object.hasOwn(PICTURE_MODELS, n) ? (n as PictureModel) : DEFAULT_PICTURE_MODEL;
}

/** Pixel size per shape. A wide scene is 3:1, so the short lore banner trims only a little off its top and bottom. */
export const PICTURE_SIZES: Record<PictureShape, { width: number; height: number }> = {
  portrait: { width: 1024, height: 1024 },
  body: { width: 1024, height: 1024 },
  scene: { width: 1920, height: 640 },
  map: { width: 1024, height: 1024 },
};

/** The pixel size a model paints for a shape: FLUX.1 schnell only paints 1024 squares. */
export function pictureSize(shape: PictureShape, model: PictureModel = DEFAULT_PICTURE_MODEL) {
  return PICTURE_MODELS[model].sized ? PICTURE_SIZES[shape] : { width: 1024, height: 1024 };
}

/**
 * The request fields. FLUX.1 schnell takes JSON with only prompt and steps (a "seed" got a 400 on Dec 6);
 * FLUX.2 klein takes multipart form fields, steps fixed at 4.
 */
export function pictureBody(subject: string, shape: PictureShape = "portrait", model: PictureModel = DEFAULT_PICTURE_MODEL, mood = ""): Record<string, string | number> {
  const prompt = picturePrompt(subject, shape, mood);
  if (!PICTURE_MODELS[model].sized) return { prompt, steps: 4 };
  const { width, height } = pictureSize(shape, model);
  return { prompt, width, height };
}

/** What one picture costs past the free allowance, in dollars (Cloudflare's published Neuron rates). */
export function pictureCostUsd(shape: PictureShape, model: PictureModel = DEFAULT_PICTURE_MODEL): number {
  const { width, height } = pictureSize(shape, model);
  const tiles = Math.ceil(width / 512) * Math.ceil(height / 512);
  const neurons = model === "flux-1-schnell" ? tiles * 4.8 + 4 * 9.6 : tiles * 26.05;
  return Math.round(neurons * USD_PER_NEURON * 1e6) / 1e6;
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

/** "image/png" or "image/jpeg" from the first bytes (FLUX.2 may answer with either), or null. */
export function imageMime(b: Uint8Array): "image/png" | "image/jpeg" | "image/webp" | null {
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return "image/png";
  if (b[0] === 0xff && b[1] === 0xd8) return "image/jpeg";
  if (b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && b[8] === 0x57 && b[9] === 0x45) return "image/webp";
  return null;
}

/** Width and height of a PNG (IHDR) or JPEG, or null. */
export function imageSize(b: Uint8Array): { width: number; height: number } | null {
  if (imageMime(b) === "image/png" && b.length >= 24) {
    const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
    return { width: v.getUint32(16), height: v.getUint32(20) };
  }
  return jpegSize(b);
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
export function aiPictureName(subject: string, about?: { entity: string; shape: PictureShape }): string {
  // Made from an entry: the entry's name reads better than the request, which is often an instruction ("Keep the armour…").
  if (about?.entity.trim()) return `${about.entity.trim()}, ${PICTURE_SHAPES[about.shape].toLowerCase()} (AI)`;
  const s = subject.replace(/\s+/g, " ").trim();
  const short = s.length > 60 ? `${s.slice(0, 60).replace(/[ ,.;:]+\S*$/, "")}…` : s;
  return `${short.charAt(0).toUpperCase()}${short.slice(1)} (AI)`;
}
