// 3D model requests: the flow's cards and fields (Carter's picks, Dec 7 2026).
// A quick pass of four cards, then optional detail cards, one card that changes with the
// kind, and a DM-only card. Pure data, so the flow, the brief and the tests share it.
import type { ModelKind, ModelStatus } from "@/lib/supabase/types-models";

export type { ModelKind, ModelStatus };

/** chips: 2-3 options only (Carter's rule); select: a dropdown for longer lists. */
export type FieldKind = "text" | "long" | "chips" | "select" | "colors" | "pictures";

export type Field = {
  key: string;
  label: string;
  kind: FieldKind;
  hint?: string;
  options?: { value: string; label: string }[];
  /** Shown only when another answer has one of these values. */
  showIf?: { key: string; in: string[] };
};

export type Card = {
  key: string;
  title: string;
  /** One line under the title saying what the builder gets from it. */
  why: string;
  fields: Field[];
  quick?: boolean;
  dmOnly?: boolean;
};

export const KINDS: { value: ModelKind; label: string; hint: string }[] = [
  { value: "character", label: "Character (PC or NPC)", hint: "A person: body, face, outfit, gear" },
  { value: "creature", label: "Monster or creature", hint: "Anatomy, skin, how it moves" },
  { value: "building", label: "Building", hint: "Walls, roof, floors, doors" },
  { value: "place", label: "Place", hint: "A scene: ground, landmarks, weather" },
  { value: "artifact", label: "Artifact or item", hint: "Something you can hold or wear" },
];

export const kindLabel = (k: ModelKind) => KINDS.find((x) => x.value === k)?.label ?? k;

export const STATUS_LABEL: Record<ModelStatus, string> = {
  waiting: "Waiting for the DM",
  changes: "Changes asked",
  approved: "Ready to build",
  building: "Building",
  done: "Done",
  declined: "Not this time",
};

/** Short label for the DM's queue, where "the DM" is you. */
export const DM_STATUS_LABEL: Record<ModelStatus, string> = { ...STATUS_LABEL, waiting: "Waiting for you" };

const BUILDING_WORDS = /\b(lighthouse|tower|manor|house|tavern|inn|temple|chapel|church|shrine|castle|keep|fort|fortress|shop|mill|hall|barn|bridge|gate|palace|guildhall|warehouse)\b/i;

/** The kind an entry most likely needs. Places named like a building start as a building. */
export function kindForEntry(type: string, name = "", tags: string[] = []): ModelKind {
  if (type === "npc" || type === "pc" || type === "deity") return "character";
  if (type === "creature") return "creature";
  if (["shop", "church", "tavern"].includes(type)) return "building";
  if (["location", "site", "region", "plane", "settlement"].includes(type)) {
    return BUILDING_WORDS.test(`${name} ${tags.join(" ")}`) ? "building" : "place";
  }
  return "artifact";
}

const opts = (...xs: string[]) => xs.map((x) => ({ value: x.toLowerCase().replace(/\s+/g, "-"), label: x }));

export const USE_OPTIONS = [
  { value: "screen", label: "Screen" },
  { value: "print", label: "Print" },
  { value: "both", label: "Both" },
];
export const LEVEL_OPTIONS = [
  { value: "table", label: "Table" },
  { value: "high", label: "High" },
  { value: "hero", label: "Hero" },
];

export const QUICK_CARDS: Card[] = [
  {
    key: "use",
    title: "What it's for",
    why: "Screen models get renders and a turntable. Print models must be one solid piece on a base.",
    quick: true,
    fields: [
      { key: "use", label: "Use", kind: "chips", options: USE_OPTIONS, hint: "Screen: TV and pages. Print: a mini you can hold." },
      {
        key: "print_scale",
        label: "Print scale",
        kind: "chips",
        options: opts("28 mm", "32 mm", "54 mm"),
        hint: "Height of a human-sized figure, feet to eyes. 28 mm: classic tabletop size that most D&D minis and terrain use. 32 mm: a bit bigger and chunkier; most newer minis, still fine next to 28 mm. 54 mm: about twice as tall, for display pieces and painting, too big for the battle map.",
        showIf: { key: "use", in: ["print", "both"] },
      },
    ],
  },
  {
    key: "oneline",
    title: "In one line",
    why: "The look in one sentence, as you'd say it at the table.",
    quick: true,
    fields: [{ key: "oneline", label: "In one line", kind: "text", hint: "A weathered smuggler captain with a lopsided grin and a salt-stained coat" }],
  },
  {
    key: "must",
    title: "Must be right",
    why: "The one or two things that make it unmistakable. The builder checks these last.",
    quick: true,
    fields: [{ key: "must", label: "Must be right", kind: "long", hint: "One per line: the open brass compass in his right hand" }],
  },
];

export const DETAIL_CARDS: Card[] = [
  {
    key: "refs",
    title: "Reference pictures",
    why: "The page's picture is always included. Add photos or drawings, and links to anything else it should look like.",
    fields: [
      { key: "ref_pics", label: "Pictures", kind: "pictures", hint: "From your photo library, camera or files. Up to 6." },
      { key: "refs", label: "Other references", kind: "long", hint: "One per line: a link, or “like the armour in the Ravenloft cover”" },
    ],
  },
  {
    key: "size",
    title: "Size and scale",
    why: "Real size keeps it right next to everything else on the table.",
    fields: [
      { key: "size", label: "Height or size", kind: "text", hint: "1.78 m tall · 40 ft long · fits in one hand" },
      { key: "compare", label: "Compared to a person", kind: "text", hint: "Twice as tall as a human" },
    ],
  },
  {
    key: "shape",
    title: "Shape and silhouette",
    why: "What you'd recognise from across a room.",
    fields: [{ key: "shape", label: "Shape and proportions", kind: "long", hint: "Broad shoulders, slight paunch, long coat flaring at the knees" }],
  },
  {
    key: "materials",
    title: "Materials",
    why: "Each part, what it's made of and its condition. Sets how it catches light.",
    fields: [{ key: "materials", label: "Materials", kind: "long", hint: "One per line, part: material, condition\nCoat: wool, salt-crusted hem\nButtons: brass, tarnished" }],
  },
  {
    key: "colors",
    title: "Colours",
    why: "Up to five colours and where each goes.",
    fields: [{ key: "colors", label: "Colours", kind: "colors" }],
  },
  {
    key: "wear",
    title: "Wear and story",
    why: "Age, damage, dirt and repairs: the history you can see on it.",
    fields: [{ key: "wear", label: "Wear and story", kind: "long", hint: "Twenty years at sea: faded shoulders, salt stains, a patched elbow" }],
  },
  {
    key: "pose",
    title: "Pose or state",
    why: "Characters: pose and expression. Objects: open or shut, lit or dark.",
    fields: [{ key: "pose", label: "Pose or state", kind: "long", hint: "Weight on one leg, thumb in belt, lifting the compass lid" }],
  },
  {
    key: "mood",
    title: "Light and effects",
    why: "For renders: time of day, magic glow, smoke, water.",
    fields: [{ key: "mood", label: "Light and effects", kind: "long", hint: "Low lantern light, a faint green glow from the runes" }],
  },
  {
    key: "avoid",
    title: "Must not",
    why: "Anything that would make it wrong.",
    fields: [{ key: "avoid", label: "Must not", kind: "long", hint: "No hat. Nothing shiny or new-looking." }],
  },
  {
    key: "level",
    title: "Detail level",
    why: "Higher takes longer to build and makes a bigger file.",
    fields: [{ key: "level", label: "Detail level", kind: "chips", options: LEVEL_OPTIONS, hint: "Table: fast. High: close-ups hold up. Hero: the best, slowest." }],
  },
];

const SIZE_CATEGORIES = opts("Tiny", "Small", "Medium", "Large", "Huge", "Gargantuan");

export const KIND_CARDS: Record<ModelKind, Card> = {
  character: {
    key: "kind",
    title: "The character",
    why: "Body, face and outfit are what make a person read as real.",
    fields: [
      { key: "ancestry", label: "Ancestry and body", kind: "text", hint: "Human, about 55, medium build" },
      { key: "face", label: "Face", kind: "long", hint: "Crooked nose, crow's feet, grey stubble, half-smile" },
      { key: "hair", label: "Hair", kind: "text", hint: "Salt-and-pepper, tied back with tarred cord" },
      { key: "outfit", label: "Outfit, inside to outside", kind: "long", hint: "One layer per line\nLinen shirt, sleeves rolled\nOxblood leather waistcoat" },
      { key: "armour", label: "Armour", kind: "text" },
      { key: "weapons", label: "Weapons and gear, and which hand", kind: "long", hint: "Cutlass, left hip" },
      { key: "signature", label: "Signature item", kind: "text" },
    ],
  },
  creature: {
    key: "kind",
    title: "The creature",
    why: "Real animals and anatomy make a monster believable.",
    fields: [
      { key: "like", label: "Real animals it's like", kind: "text", hint: "Drowned human crossed with an eel" },
      { key: "size_cat", label: "Size category", kind: "select", options: SIZE_CATEGORIES },
      { key: "limbs", label: "Limbs and how it moves", kind: "long", hint: "Crawls on long arms, legs drag" },
      { key: "skin", label: "Skin, scales or fur", kind: "text", hint: "Bloated grey skin, barnacles on the shoulders" },
      { key: "head", label: "Head, mouth and eyes", kind: "long" },
      { key: "scary", label: "What makes it scary", kind: "text" },
    ],
  },
  building: {
    key: "kind",
    title: "The building",
    why: "Footprint, style and materials, from the ground up.",
    fields: [
      { key: "footprint", label: "Footprint and floors", kind: "text", hint: "Round tower, 8 m across, 5 floors" },
      { key: "style", label: "Style and era", kind: "text", hint: "Weathered coastal stonework, centuries old" },
      { key: "roof", label: "Roof", kind: "text" },
      { key: "walls", label: "Walls", kind: "text" },
      { key: "openings", label: "Doors and windows", kind: "text" },
      { key: "inside", label: "Inside", kind: "chips", options: [{ value: "none", label: "None" }, { value: "ground", label: "Ground floor" }, { value: "all", label: "All floors" }] },
      { key: "surroundings", label: "Surroundings", kind: "long", hint: "Black rock, a landing stage, seals below" },
    ],
  },
  place: {
    key: "kind",
    title: "The place",
    why: "A scene: what the ground is, what stands out, and where the camera sits.",
    fields: [
      { key: "area", label: "Area size", kind: "text", hint: "About 40 by 30 m" },
      { key: "ground", label: "Ground", kind: "text", hint: "Mud, reeds and broken flagstones" },
      { key: "landmarks", label: "Landmarks (up to five)", kind: "long", hint: "One per line" },
      { key: "plants", label: "Plants and water", kind: "text" },
      { key: "weather", label: "Weather", kind: "text" },
      { key: "camera", label: "Camera", kind: "chips", options: [{ value: "top", label: "Top-down" }, { value: "eye", label: "Eye level" }, { value: "both", label: "Both" }] },
    ],
  },
  artifact: {
    key: "kind",
    title: "The artifact",
    why: "How big it is in the hand and the exact words on it.",
    fields: [
      { key: "hand_size", label: "Size in the hand", kind: "text", hint: "Palm-sized, 6 cm across" },
      { key: "held", label: "How it's held or worn", kind: "text" },
      { key: "parts", label: "Parts", kind: "long", hint: "One per line: lid, needle, chain" },
      { key: "engraving", label: "Engravings, and their exact words", kind: "long" },
      { key: "magic", label: "Magic effect and its colour", kind: "text" },
    ],
  },
};

export const HIDDEN_CARD: Card = {
  key: "hidden",
  title: "Hidden details",
  why: "Things players don't know yet, like a secret compartment or a true form. Built in, never shown in their copy.",
  dmOnly: true,
  fields: [{ key: "hidden", label: "Hidden details", kind: "long", hint: "A false bottom in the lid holds a folded map" }],
};

export type Answers = Record<string, string>;

/** Answers kept from untrusted JSON: known keys only, strings only, trimmed and capped. */
/** Reference pictures live in the world's folder under refs/; anything else is dropped. */
export const REF_PATH = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/refs\/[0-9a-f-]{36}\.(webp|jpg|png)$/;
export const MAX_REF_PICS = 6;
export const refPictures = (a: Answers, worldId?: string) =>
  (a.ref_pics ?? "")
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => REF_PATH.test(l) && (!worldId || l.startsWith(`${worldId}/`)))
    .slice(0, MAX_REF_PICS);

export function cleanAnswers(raw: unknown, kind: ModelKind): Answers {
  const allowed = new Set([...QUICK_CARDS, ...DETAIL_CARDS, KIND_CARDS[kind]].flatMap((c) => c.fields.map((f) => f.key)));
  const out: Answers = {};
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return out;
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (!allowed.has(k) || typeof v !== "string") continue;
    const t = v.replace(/\r\n/g, "\n").trim().slice(0, 4000);
    if (t) out[k] = t;
  }
  if (out.ref_pics) {
    const pics = refPictures(out).join("\n");
    if (pics) out.ref_pics = pics;
    else delete out.ref_pics;
  }
  return out;
}

export const fieldShown = (f: Field, a: Answers) => !f.showIf || f.showIf.in.includes(a[f.showIf.key] ?? "");

/** How filled a card is: 0 none, 1 some, 2 every shown field. */
export function cardFill(card: Card, a: Answers): 0 | 1 | 2 {
  const shown = card.fields.filter((f) => fieldShown(f, a));
  const n = shown.filter((f) => (a[f.key] ?? "").trim()).length;
  return n === 0 ? 0 : n === shown.length ? 2 : 1;
}

/**
 * How ready the brief is to build, 0-100: the quick pass is worth 40, the kind card 30 and
 * the detail cards 30. Labels match the meter on the flow.
 */
export function readiness(kind: ModelKind, a: Answers): { score: number; label: string } {
  const part = (cards: Card[]) => {
    const fields = cards.flatMap((c) => c.fields.filter((f) => fieldShown(f, a)));
    return fields.length ? fields.filter((f) => (a[f.key] ?? "").trim()).length / fields.length : 0;
  };
  const score = Math.round(40 * part(QUICK_CARDS) + 30 * part([KIND_CARDS[kind]]) + 30 * part(DETAIL_CARDS));
  const label = score >= 85 ? "Great" : score >= 65 ? "Good" : score >= 35 ? "Buildable" : "Too thin to build well";
  return { score, label };
}

/** What a request needs before it can be sent: the use and either a line or a must-have. */
export function missingToSend(a: Answers): string | null {
  if (!a.use) return "Pick what it's for";
  if (!a.oneline && !a.must) return "Describe it in one line";
  return null;
}
