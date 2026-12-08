// What Tripo is told: a short prompt written from the request's answers. No AI, so it is free
// and the same every time. Pure and tested. Hidden details stay out unless the DM opts in.
import type { Answers, ModelKind } from "./catalog";

/** Tripo's text prompt limit (API docs: 1024 characters). */
export const TRIPO_PROMPT_MAX = 1024;

export type TripoPreset = "draft" | "good" | "best";

/**
 * Presets and their reference costs in Tripo Studio credits (Tripo's published credit rules,
 * Dec 2026): HD H3.1 base 15, H3.5 base 30, 2K texture 10, 4K +10, PBR 5, detailed geometry 15.
 * The API bills the same tasks in USD at about 1 credit = $0.01.
 */
export const TRIPO_PRESETS: Record<TripoPreset, { label: string; model: string; texture: "2k" | "4k"; pbr: boolean; detailed: boolean; credits: number; hint: string }> = {
  draft: { label: "Draft", model: "v3.1-20260211", texture: "2k", pbr: false, detailed: false, credits: 25, hint: "H3.1, 2K texture. Quick look." },
  good: { label: "Good", model: "v3.5-20261108", texture: "2k", pbr: true, detailed: false, credits: 45, hint: "H3.5, 2K texture, PBR." },
  best: { label: "Best", model: "v3.5-20261108", texture: "4k", pbr: true, detailed: true, credits: 70, hint: "H3.5 detailed geometry, 4K texture, PBR." },
};

const OPENERS: Record<ModelKind, string> = {
  character: "A full-body 3D character, standing in a relaxed A-pose.",
  creature: "A full-body 3D creature, in a clear neutral stance.",
  building: "A complete 3D building, seen whole from outside.",
  place: "A small 3D diorama of a place on a flat base.",
  artifact: "A single 3D object, centred, shown whole.",
};

const clean = (s?: string) =>
  (s ?? "")
    .split("\n")
    .map((l) => l.replace(/^\s*[-*•\d.)]+\s*/, "").trim())
    .filter(Boolean);

/** "Coat: wool, salt-crusted" → "coat of wool, salt-crusted". Lines join into one sentence. */
const sentence = (parts: (string | undefined | false)[]) => {
  const s = parts.filter(Boolean).join(", ").replace(/\s+/g, " ").trim();
  if (!s) return "";
  return s[0].toUpperCase() + s.slice(1) + (/[.!?]$/.test(s) ? "" : ".");
};

const joinLines = (s?: string) => clean(s).join(", ");

/** Colour lines are "#1f2a44 coat"; Tripo reads words, so keep only the words. */
const colourWords = (s?: string) =>
  clean(s)
    .map((l) => l.replace(/#[0-9a-f]{6}\b/gi, "").trim())
    .filter(Boolean)
    .join(", ");

export type TripoPromptInput = {
  kind: ModelKind;
  answers: Answers;
  /** DM-only details; used only with `includeHidden`. */
  hidden?: string;
  includeHidden?: boolean;
};

/** The positive prompt plus the "must not" lines as a negative prompt. */
export function tripoPrompt({ kind, answers: a, hidden, includeHidden }: TripoPromptInput): { prompt: string; negative: string } {
  const parts: string[] = [OPENERS[kind]];
  parts.push(sentence([a.oneline]));
  if (kind === "character") {
    parts.push(sentence([a.ancestry, a.shape]));
    parts.push(sentence([a.face]));
    parts.push(sentence([a.hair && `hair: ${a.hair}`]));
    parts.push(sentence([joinLines(a.outfit) && `wearing ${joinLines(a.outfit)}`, a.armour && `armour: ${a.armour}`]));
    parts.push(sentence([joinLines(a.weapons)]));
    parts.push(sentence([a.signature && `signature item: ${a.signature}`]));
  } else if (kind === "creature") {
    parts.push(sentence([a.like && `like ${a.like}`, a.size_cat && `${a.size_cat} size`, a.shape]));
    parts.push(sentence([a.limbs]));
    parts.push(sentence([a.skin]));
    parts.push(sentence([a.head]));
  } else if (kind === "building") {
    parts.push(sentence([a.style, a.footprint]));
    parts.push(sentence([a.roof && `roof: ${a.roof}`, a.walls && `walls: ${a.walls}`, a.openings && `doors and windows: ${a.openings}`]));
    parts.push(sentence([a.surroundings && `around it: ${a.surroundings}`]));
  } else if (kind === "place") {
    parts.push(sentence([a.area, a.ground && `ground: ${a.ground}`]));
    parts.push(sentence([joinLines(a.landmarks) && `landmarks: ${clean(a.landmarks).slice(0, 5).join(", ")}`]));
    parts.push(sentence([a.plants, a.weather]));
  } else {
    parts.push(sentence([a.hand_size, a.held, a.shape]));
    parts.push(sentence([joinLines(a.parts)]));
    parts.push(sentence([a.engraving && `engraved: ${a.engraving}`, a.magic]));
  }
  parts.push(sentence([joinLines(a.must)]));
  parts.push(sentence([joinLines(a.materials)]));
  parts.push(sentence([a.wear]));
  parts.push(sentence([kind === "character" || kind === "creature" ? "" : a.pose]));
  parts.push(sentence([colourWords(a.colors) && `colours: ${colourWords(a.colors)}`]));
  if (includeHidden && hidden?.trim()) parts.push(sentence([hidden.trim()]));
  parts.push("Hand-painted fantasy miniature style, clean readable shapes, plain background.");

  // Keep the opener, the one-liner and the style line; drop later detail first when too long.
  const style = parts.pop()!;
  let prompt = "";
  for (const p of parts.filter(Boolean)) {
    const next = prompt ? `${prompt} ${p}` : p;
    if (next.length + style.length + 1 > TRIPO_PROMPT_MAX) break;
    prompt = next;
  }
  prompt = `${prompt} ${style}`.slice(0, TRIPO_PROMPT_MAX);
  const negative = clean(a.avoid).join(", ").slice(0, 255);
  return { prompt, negative };
}
