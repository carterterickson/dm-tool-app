// Asset library helpers (F-09.01). Pure, unit-tested.

export type AssetKind = "image" | "pdf" | "audio" | "other";

/** Supabase Free: 1 GB storage per project, 50 MB per file. */
export const FREE_STORAGE_BYTES = 1024 ** 3;
export const MAX_UPLOAD_BYTES = 25 * 1024 ** 2;
/** Long edge after conversion. Battle maps stay sharp on a 4K TV; everything else is smaller. */
export const MAX_EDGE = { map: 6000, image: 2400, thumb: 360 } as const;

/**
 * The sections of the Assets page, in order: by what a file shows (Carter, #499 pick A), so a
 * person's pictures sit together under People. 3D models always shows, even empty (#437).
 */
export const ASSET_GROUPS = ["People", "Places and maps", "Items and handouts", "Other pictures", "Audio", "3D models", "Other files"] as const;
export type AssetGroup = (typeof ASSET_GROUPS)[number];

const PEOPLE = new Set(["pc", "npc", "creature", "deity", "faction"]);
const PLACES = new Set(["location", "place", "region", "settlement"]);
const ITEMS = new Set(["item", "clue"]);

/** Which section an asset sits in, from its kind, tags and the type of the wiki entry it shows. */
export function assetGroup(a: { kind: string; tags: string[] }, entityType?: string | null): AssetGroup {
  const has = (t: string) => a.tags.includes(t);
  if (has("3d")) return "3D models";
  if (a.kind === "audio") return "Audio";
  if (a.kind === "pdf" || has("handout")) return "Items and handouts";
  if (a.kind !== "image") return "Other files";
  if (has("map")) return "Places and maps";
  if (entityType && PEOPLE.has(entityType)) return "People";
  if (entityType && PLACES.has(entityType)) return "Places and maps";
  if (entityType && ITEMS.has(entityType)) return "Items and handouts";
  if (has("portrait") || has("token") || has("full body")) return "People";
  if (has("item")) return "Items and handouts";
  return "Other pictures";
}

/** "Seraphine Vold (Rapid Assets)" → "seraphine vold": the name without a trailing note, for matching to an entry. */
export const baseName = (name: string) =>
  name
    .replace(/\.[a-z0-9]{2,4}$/i, "")
    .replace(/\s*\([^)]*\)\s*$/, "")
    .replace(/[\s_-]+/g, " ")
    .trim()
    .toLowerCase();

/**
 * The wiki entry an asset shows: its linked entry (portrait or token first), else an entry whose
 * name matches the file's name without its note ("Seraphine Vold (Rapid Assets)").
 */
export function assetEntity<E extends { id: string; name: string; type: string }>(
  a: { name: string; links: { entityId: string; role: string }[] },
  byId: Map<string, E>,
  byName: Map<string, E>,
): E | null {
  const order = ["portrait", "token", "other", "handout", "map", "ambience"];
  const links = [...a.links].sort((x, y) => order.indexOf(x.role) - order.indexOf(y.role));
  for (const l of links) {
    const e = byId.get(l.entityId);
    if (e) return e;
  }
  return byName.get(baseName(a.name)) ?? null;
}

/** Tall pictures (portraits, full-body art) crop from the top so the face shows (#499). */
export const faceFirst = (a: { width: number | null; height: number | null; tags: string[] }) =>
  (!!a.width && !!a.height && a.height > a.width * 1.05) || a.tags.includes("full body") || a.tags.includes("portrait");

export function kindFromMime(mime: string): AssetKind {
  if (mime.startsWith("image/")) return "image";
  if (mime === "application/pdf") return "pdf";
  if (mime.startsWith("audio/")) return "audio";
  return "other";
}

/** Scales (w, h) down so the long edge is at most `max`. Never scales up. */
export function fitWithin(w: number, h: number, max: number): { width: number; height: number } {
  const scale = Math.min(1, max / Math.max(w, h));
  return { width: Math.max(1, Math.round(w * scale)), height: Math.max(1, Math.round(h * scale)) };
}

export function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 ** 2) return `${(n / 1024).toFixed(0)} KB`;
  if (n < 1024 ** 3) return `${(n / 1024 ** 2).toFixed(1)} MB`;
  return `${(n / 1024 ** 3).toFixed(2)} GB`;
}

const STOP = new Set(["the", "and", "of", "a", "an", "final", "copy", "img", "image", "map", "v1", "v2", "v3", "hd", "4k", "gridless", "grid", "day", "night"]);
const KEEP = new Set(["map", "day", "night", "grid", "gridless"]);
const ALIAS: Record<string, string> = { inn: "tavern", pub: "tavern", woods: "forest", wood: "forest", cave: "cavern", crypt: "dungeon", tomb: "dungeon", keep: "castle", npc: "portrait", token: "token" };

/**
 * Tags from a filename (T-09.01.03): "Forest_Ambush-Map_30x20_night.jpg" →
 * ["forest", "ambush", "map", "night", "30x20"]. Grid sizes like 30x20 are kept.
 */
export function autoTags(filename: string): string[] {
  const base = filename.replace(/\.[a-z0-9]{2,5}$/i, "");
  const words = base
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
  const out: string[] = [];
  for (const w of words) {
    if (/^\d+x\d+$/.test(w)) {
      out.push(w);
      continue;
    }
    if (/^\d+$/.test(w) || w.length < 3) continue;
    if (STOP.has(w) && !KEEP.has(w)) continue;
    const tag = ALIAS[w] ?? w;
    if (!out.includes(tag)) out.push(tag);
  }
  return out.slice(0, 8);
}

/** "Forest_Ambush-Map_30x20.jpg" → "Forest Ambush Map 30x20". */
export function niceName(filename: string): string {
  return (
    filename
      .replace(/\.[a-z0-9]{2,5}$/i, "")
      .replace(/[_-]+/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 200) || "Untitled"
  );
}

/** Grid size from a filename like "..._30x20" (cells across × down), used to pre-fit the grid. */
export function gridFromName(filename: string): { cols: number; rows: number } | null {
  const m = filename.match(/(?:^|[^0-9])(\d{1,3})\s*x\s*(\d{1,3})(?:[^0-9]|$)/i);
  if (!m) return null;
  const cols = Number(m[1]);
  const rows = Number(m[2]);
  return cols >= 4 && rows >= 4 && cols <= 200 && rows <= 200 ? { cols, rows } : null;
}

export function matchesQuery(a: { name: string; tags: string[]; folder: string }, q: string): boolean {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const hay = `${a.name} ${a.tags.join(" ")} ${a.folder}`.toLowerCase();
  return words.every((w) => hay.includes(w));
}
