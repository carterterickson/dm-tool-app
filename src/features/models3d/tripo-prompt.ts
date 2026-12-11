// What Tripo is told: a short prompt written from the request's answers. No AI, so it is free
// and the same every time. Pure and tested. Hidden details stay out unless the DM opts in.
import type { Answers, ModelKind } from "./catalog";
import { coveredTopics, knownLookSentences } from "./known-looks";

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
  const s = parts
    .filter((p): p is string => !!p)
    .map((p) => p.trim().replace(/[.,;\s]+$/, ""))
    .filter(Boolean)
    .join(", ").replace(/\s+/g, " ").trim();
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
  /** The usual look of what's named (lore-looks.ts, by AI). The fixed list is used when left out. */
  looks?: string[];
};

/** Which answers name what it is (not its gear: "a giant's sword" doesn't make a giant). */
const IDENTITY: Partial<Record<ModelKind, string[]>> = { character: ["oneline", "ancestry", "face"], creature: ["oneline", "like", "shape", "skin", "head"] };

/** The answers that say what it is. */
export const identityText = (kind: ModelKind, a: Answers) => (IDENTITY[kind] ?? []).map((k) => a[k] ?? "").join("\n");

/** Known looks for the species or creature the request names; every answer counts as the DM's own words. */
export function lookSentencesFor(kind: ModelKind, a: Answers): string[] {
  const keys = IDENTITY[kind];
  if (!keys) return [];
  const about = identityText(kind, a);
  const own = Object.values(a).map((v) => String(v ?? "")).join("\n");
  return knownLookSentences(about, own, coveredTopics(a));
}

/** Every detail of the brief as short sentences, most important first. Pure. */
function details({ kind, answers: a, hidden, includeHidden, looks: given }: TripoPromptInput): string[] {
  const parts: string[] = [];
  parts.push(sentence([a.oneline]));
  // Review #553: the usual look of whatever is named, minus anything the DM described.
  const looks = given ?? lookSentencesFor(kind, a);
  if (kind === "character") {
    parts.push(sentence([a.ancestry, a.shape]));
    parts.push(...looks.map((l) => LOOK + l));
    parts.push(sentence([a.face]));
    parts.push(sentence([a.hair && `hair: ${a.hair}`]));
    parts.push(sentence([joinLines(a.outfit) && `wearing ${joinLines(a.outfit)}`, a.armour && `armour: ${a.armour}`]));
    parts.push(sentence([joinLines(a.weapons)]));
    parts.push(sentence([a.signature && `signature item: ${a.signature}`]));
  } else if (kind === "creature") {
    parts.push(sentence([a.like && `like ${a.like}`, a.size_cat && `${a.size_cat} size`, a.shape]));
    parts.push(...looks.map((l) => LOOK + l));
    parts.push(sentence([a.limbs]));
    parts.push(sentence([a.skin]));
    parts.push(sentence([a.head]));
  } else if (kind === "building") {
    parts.push(sentence([a.style, a.footprint]));
    parts.push(...looks.map((l) => LOOK + l));
    parts.push(sentence([a.roof && `roof: ${a.roof}`, a.walls && `walls: ${a.walls}`, a.openings && `doors and windows: ${a.openings}`]));
    parts.push(sentence([a.surroundings && `around it: ${a.surroundings}`]));
  } else if (kind === "place") {
    parts.push(sentence([a.area, a.ground && `ground: ${a.ground}`]));
    parts.push(...looks.map((l) => LOOK + l));
    parts.push(sentence([joinLines(a.landmarks) && `landmarks: ${clean(a.landmarks).slice(0, 5).join(", ")}`]));
    parts.push(sentence([a.plants, a.weather]));
  } else {
    parts.push(sentence([a.hand_size, a.held, a.shape]));
    parts.push(...looks.map((l) => LOOK + l));
    parts.push(sentence([joinLines(a.parts)]));
    parts.push(sentence([a.engraving && `engraved: ${a.engraving}`, a.magic]));
  }
  parts.push(sentence([joinLines(a.must)]));
  parts.push(sentence([joinLines(a.materials) && `materials: ${joinLines(a.materials)}`]));
  parts.push(sentence([colourWords(a.colors) && `colours: ${colourWords(a.colors)}`]));
  parts.push(sentence([a.wear && `wear: ${a.wear}`]));
  parts.push(sentence([kind === "character" || kind === "creature" ? "" : a.pose]));
  if (includeHidden && hidden?.trim()) parts.push(sentence([hidden.trim()]));
  return parts.filter(Boolean);
}

/** Opener + details + closing line, dropping later details first so it fits `max`. */
/** Marks a usual-look sentence: the DM's own details get the room first (Codex on #582). */
const LOOK = "\u0001";
const unmark = (p: string) => (p.startsWith(LOOK) ? p.slice(1) : p);

/** Opener + details + closing line, dropping later details first so it fits `max`; usual looks only in the room left. */
function fit(opener: string, parts: string[], style: string, max: number): string {
  const keep = new Set<number>();
  let used = opener.length + style.length + 1;
  for (const pass of [false, true])
    parts.forEach((p, i) => {
      if (p.startsWith(LOOK) !== pass) return;
      const len = unmark(p).length + 1;
      if (used + len > max) return;
      keep.add(i);
      used += len;
    });
  const body = parts.filter((_, i) => keep.has(i)).map(unmark);
  return [opener, ...body, style].join(" ").slice(0, max);
}

/** The positive prompt plus the "must not" lines as a negative prompt. */
export function tripoPrompt(input: TripoPromptInput): { prompt: string; negative: string } {
  const prompt = fit(OPENERS[input.kind], details(input), "Hand-painted fantasy miniature style, clean readable shapes, plain background.", TRIPO_PROMPT_MAX);
  const negative = clean(input.answers.avoid).join(", ").slice(0, 255);
  return { prompt, negative };
}

/**
 * Words for the concept picture Tripo builds from (Carter, Dec 8, note #474: Tripo's picture-to-3D
 * step reads no words, so the whole brief has to be in the picture). One subject, whole, front-on,
 * flat light on a plain background: what image-to-3D reads best. Longer than Tripo's 1,024 limit.
 */
export const CONCEPT_PROMPT_MAX = 1800;

const CONCEPT_OPENERS: Record<ModelKind, string> = {
  character: "Character concept art for a 3D model: exactly one full-body figure, front view, standing in an A-pose with arms slightly away from the body and feet apart, whole figure from head to feet in frame.",
  creature: "Creature concept art for a 3D model: exactly one full-body creature, three-quarter front view, neutral stance, whole creature in frame with space around it.",
  building: "Concept art for a 3D model of one building: three-quarter view from slightly above, the whole building in frame, nothing else around it.",
  place: "Concept art for a 3D diorama: one small square diorama on a flat base, three-quarter view from above, the whole base in frame.",
  artifact: "Concept art for a 3D model of one object: three-quarter view, the whole object centred and in frame.",
};

export function conceptPrompt(input: TripoPromptInput): string {
  const avoid = clean(input.answers.avoid).join(", ");
  const style = `Plain light grey background, soft even studio light, no cast shadows, no text, no frame, nothing cropped${avoid ? `. Not: ${avoid}` : ""}. Painted fantasy concept art, clear readable shapes.`;
  return fit(CONCEPT_OPENERS[input.kind], details(input), style.slice(0, 400), CONCEPT_PROMPT_MAX);
}

/** The longest picture prompt sent to Rapid Assets (Carter, Dec 9). Longer ones are condensed first. */
export const PICTURE_PROMPT_MAX = 2000;

/** Carter's pick (Dec 9): people and creatures full body, in an action pose. */
const PICTURE_OPENERS: Record<ModelKind, string> = {
  character: "Fantasy character illustration: exactly one full-body figure in a dynamic action pose, whole figure from head to feet in frame.",
  creature: "Fantasy creature illustration: exactly one full-body creature in a dynamic action pose, the whole creature in frame.",
  building: "Fantasy illustration of one building, three-quarter view, the whole building in frame with its surroundings.",
  place: "Fantasy scene illustration of a place, wide establishing view.",
  artifact: "Fantasy illustration of one object, centred, shown whole.",
};

/** Every answer on a picture request as one prompt, nothing dropped (condensing comes after). Pure. */
export function picturePrompt(input: TripoPromptInput): string {
  const a = input.answers;
  const avoid = clean(a.avoid).join(", ");
  const extra = [sentence([input.kind === "character" || input.kind === "creature" ? a.pose : ""]), sentence([a.mood && `light: ${a.mood}`])].filter(Boolean);
  const style = `Painted fantasy art, rich detail, clear readable shapes, no text, no frame${avoid ? `. Not: ${avoid}` : ""}.`;
  return [PICTURE_OPENERS[input.kind], ...details(input).map(unmark), ...extra, style].join(" ").replace(/\s+/g, " ").trim();
}
