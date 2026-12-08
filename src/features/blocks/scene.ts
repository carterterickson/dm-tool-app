// Scene-like blocks (Carter's picks on #400, Dec 8): a block can carry a small top-down map of
// the area and the sections the party moves through. Each section has what the players can see,
// and cards for the NPCs and objects found there. Stored as JSON in the block's DM-only "scene"
// field. Pure, so it is unit-tested; Run, Prep and the AI draft all read it through readScene.

import { z } from "zod";

/** The map's coordinate space. Everything is in these units, so the map scales to any width. */
export const MAP_W = 240;
export const MAP_H = 100;

/** Areas are drawn to fill their box (water, a building, a road). */
export const AREA_KINDS = ["water", "building", "floor", "road", "pier", "grass", "sand", "wall", "rubble", "bridge"] as const;
/** Things are drawn as a picture of what they are, sized to their box. */
export const THING_KINDS = [
  "tree", "pine", "bush", "rock", "barrel", "crate", "table", "chair", "stall", "boat", "fire", "lantern",
  "statue", "well", "door", "stairs", "altar", "bed", "tent", "cart", "chest", "pillar", "pew", "bones",
] as const;
export const FEATURE_KINDS = [...AREA_KINDS, ...THING_KINDS] as const;
export type FeatureKind = (typeof FEATURE_KINDS)[number];

export const GROUNDS = ["grass", "dirt", "stone", "wood", "sand", "snow", "cave"] as const;
export type Ground = (typeof GROUNDS)[number];

/** What each kind is called in the editor's palette and on hover. Never drawn as a label. */
export const KIND_LABEL: Record<FeatureKind, string> = {
  water: "Water", building: "Building", floor: "Room floor", road: "Road or path", pier: "Pier or deck", grass: "Grass", sand: "Sand",
  wall: "Wall", rubble: "Rubble", bridge: "Bridge",
  tree: "Tree", pine: "Pine", bush: "Bush", rock: "Rock", barrel: "Barrel", crate: "Crate", table: "Table", chair: "Chair",
  stall: "Market stall", boat: "Boat", fire: "Fire or brazier", lantern: "Lantern", statue: "Statue", well: "Well", door: "Door",
  stairs: "Stairs", altar: "Altar", bed: "Bed", tent: "Tent", cart: "Cart", chest: "Chest", pillar: "Pillar", pew: "Pew or bench", bones: "Bones",
};

/** A new feature's size, in map units. */
export const DEFAULT_SIZE: Record<FeatureKind, [number, number]> = {
  water: [80, 30], building: [40, 26], floor: [60, 40], road: [80, 10], pier: [70, 12], grass: [50, 30], sand: [50, 20],
  wall: [50, 3], rubble: [20, 12], bridge: [30, 10],
  tree: [14, 14], pine: [12, 12], bush: [8, 8], rock: [8, 6], barrel: [5, 5], crate: [6, 6], table: [12, 7], chair: [4, 4],
  stall: [16, 11], boat: [18, 7], fire: [6, 6], lantern: [4, 4], statue: [8, 8], well: [9, 9], door: [7, 3], stairs: [10, 10],
  altar: [12, 6], bed: [7, 11], tent: [14, 12], cart: [14, 8], chest: [6, 4], pillar: [5, 5], pew: [20, 4], bones: [8, 5],
};

export const isArea = (k: FeatureKind) => (AREA_KINDS as readonly string[]).includes(k);

export type Feature = { k: FeatureKind; x: number; y: number; w: number; h: number; r: number };
export type ThingKind = "npc" | "creature" | "object";
export const THING_KIND_LABEL: Record<ThingKind, string> = { npc: "NPC", creature: "Creature", object: "Object" };
export type Thing = {
  kind: ThingKind;
  name: string;
  /** The wiki entry it is, when there is one. */
  id?: string;
  /** Who they are or what it looks like: safe to describe. */
  who: string;
  voice?: string;
  lines: string[];
  /** DM only: what they know, what it does, what it takes to get it. */
  dm?: string;
  /** Where it stands on the map, if it is drawn. */
  at?: [number, number];
};
export type Section = { name: string; x: number; y: number; seen: string; things: Thing[] };
export type Scene = { ground: Ground; features: Feature[]; sections: Section[] };

export const MAX_SECTIONS = 8;
export const MAX_FEATURES = 80;
export const MAX_THINGS = 8;
/** The scene field's size cap (it is JSON, so larger than the 4000 of a text field). */
export const SCENE_MAX = 16_000;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));
const round = (n: number) => Math.round(n * 10) / 10;
const str = (max: number) => z.unknown().transform((v) => (typeof v === "string" ? v.trim().slice(0, max) : ""));
const num = z.unknown().transform((v) => (typeof v === "number" && Number.isFinite(v) ? v : Number(v) || 0));

const featureSchema = z.object({ k: z.enum(FEATURE_KINDS), x: num, y: num, w: num, h: num, r: num }).transform(
  (f): Feature => ({
    k: f.k,
    w: round(clamp(f.w || DEFAULT_SIZE[f.k][0], 2, MAP_W)),
    h: round(clamp(f.h || DEFAULT_SIZE[f.k][1], 2, MAP_H)),
    x: round(clamp(f.x, 0, MAP_W)),
    y: round(clamp(f.y, 0, MAP_H)),
    r: Math.round(((f.r % 360) + 360) % 360),
  }),
);

const point = (v: unknown): [number, number] | undefined =>
  Array.isArray(v) && v.length === 2 && v.every((n) => typeof n === "number" && Number.isFinite(n)) ? [round(clamp(v[0], 0, MAP_W)), round(clamp(v[1], 0, MAP_H))] : undefined;
const text = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

function readThing(raw: unknown): Thing | null {
  if (!raw || typeof raw !== "object") return null;
  const t = raw as Record<string, unknown>;
  const name = text(t.name, 120);
  if (!name) return null;
  const voice = text(t.voice, 200);
  const dm = text(t.dm, 1200);
  const at = point(t.at);
  return {
    kind: t.kind === "npc" || t.kind === "creature" ? t.kind : "object",
    name,
    ...(typeof t.id === "string" && UUID.test(t.id) ? { id: t.id } : {}),
    who: text(t.who, 600),
    ...(voice ? { voice } : {}),
    lines: Array.isArray(t.lines) ? t.lines.filter((l): l is string => typeof l === "string").map((l) => l.trim().slice(0, 400)).filter(Boolean).slice(0, 6) : [],
    ...(dm ? { dm } : {}),
    ...(at ? { at } : {}),
  };
}

const sectionSchema = z.object({ name: str(80), x: num, y: num, seen: str(1500), things: z.unknown() }).transform(
  (s): Section => ({
    name: s.name,
    x: round(clamp(s.x, 0, MAP_W)),
    y: round(clamp(s.y, 0, MAP_H)),
    seen: s.seen,
    things: (Array.isArray(s.things) ? s.things : []).map(readThing).filter((t): t is Thing => !!t).slice(0, MAX_THINGS),
  }),
);

export const EMPTY_SCENE: Scene = { ground: "grass", features: [], sections: [] };

/** Reads the scene field. Bad parts are dropped, never thrown; a missing field is an empty scene. */
export function readScene(raw: unknown): Scene {
  let v: unknown = raw;
  if (typeof raw === "string") {
    if (!raw.trim()) return EMPTY_SCENE;
    try {
      v = JSON.parse(raw);
    } catch {
      return EMPTY_SCENE;
    }
  }
  if (!v || typeof v !== "object") return EMPTY_SCENE;
  const o = v as Record<string, unknown>;
  const each = <T>(list: unknown, schema: z.ZodType<T>, max: number) =>
    (Array.isArray(list) ? list : []).map((x) => schema.safeParse(x)).flatMap((r) => (r.success ? [r.data] : [])).slice(0, max);
  return {
    ground: (GROUNDS as readonly string[]).includes(o.ground as string) ? (o.ground as Ground) : "grass",
    features: each(o.features, featureSchema, MAX_FEATURES),
    sections: each(o.sections, sectionSchema, MAX_SECTIONS).filter((s) => s.name || s.seen || s.things.length),
  };
}

/** The scene as the field stores it, or "" when there is nothing in it. */
export function writeScene(s: Scene): string {
  const clean = readScene(s);
  if (!clean.sections.length && !clean.features.length) return "";
  return JSON.stringify(clean).slice(0, SCENE_MAX);
}

export const hasSections = (s: Scene) => s.sections.length > 0;

/** A new feature of this kind, centred on a point. */
export function newFeature(k: FeatureKind, x = MAP_W / 2, y = MAP_H / 2): Feature {
  const [w, h] = DEFAULT_SIZE[k];
  return { k, x, y, w, h, r: 0 };
}

/** Where a new section's numbered spot goes: spread along the map, away from the others. */
export function nextSpot(s: Scene): [number, number] {
  const n = s.sections.length;
  return [round(MAP_W * (0.15 + ((n * 0.27) % 0.7))), round(MAP_H * (n % 2 ? 0.35 : 0.65))];
}

/** Plain text for the AI and search: every section's name, what's visible and who is there. */
export function sceneText(s: Scene): string {
  return s.sections
    .map((x, i) => [`${i + 1}. ${x.name}: ${x.seen}`, ...x.things.map((t) => `- ${t.name} (${THING_KIND_LABEL[t.kind]}): ${t.who}`)].join("\n"))
    .join("\n");
}
