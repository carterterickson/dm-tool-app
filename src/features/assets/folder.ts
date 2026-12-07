// Planning a folder import (Stage 8): tags from folder and file names (free, no AI), a guess at
// what each file is for, and skipping duplicate copies that map packs ship (gridded next to
// gridless, the same map at 70 and 140 px per cell). Pure, unit-tested.

import { autoTags, kindFromMime, niceName } from "./files";

export type UseAs = "map" | "token" | "portrait" | "handout" | "music" | "picture";
export const USE_AS: { value: UseAs; label: string }[] = [
  { value: "map", label: "Battle map" },
  { value: "token", label: "Token" },
  { value: "portrait", label: "Portrait" },
  { value: "handout", label: "Handout" },
  { value: "music", label: "Music or sound" },
  { value: "picture", label: "Picture" },
];

export type InFile = { path: string; size: number; type: string };
export type PlanRow = {
  path: string;
  name: string;
  folder: string;
  tags: string[];
  useAs: UseAs;
  /** Why this file starts unticked, if it does. */
  skip: string | null;
  supported: boolean;
};

/** Words that only tell copies of one map apart. */
const VARIANT = /^(gridded|grid|gridless|nogrid|no|day|night|dusk|dawn|evening|morning|hd|4k|uhd|lq|hq|lowres|highres|small|large|v\d+|\d+ppi|\d+dpi|\d+px|\d+x\d+|vtt|print|final|copy)$/;
const GRIDDED = /(^|[^a-z])(gridded|grid)([^a-z]|$)/i;
const GRIDLESS = /(gridless|no[ _-]?grid|nogrid)/i;
const SUPPORTED = /\.(png|jpe?g|webp|gif|avif|svg|pdf|mp3|ogg|wav|m4a|webm|dd2vtt|uvtt|df2vtt)$/i;

/** "AtaraxianBear/Forest Maps/Ruins/Ruins_Gridless_Day_30x20.jpg" → "atar…/ruins/ruins" key for copies. */
export function copyKey(path: string): string {
  const parts = path.split("/");
  const file = parts.pop() ?? "";
  const words = file
    .replace(/\.[a-z0-9]{2,6}$/i, "")
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w && !VARIANT.test(w));
  return [...parts.map((p) => p.toLowerCase()), words.join(" ")].join("/");
}

/** Tags from every folder on the way down, then the file name. Pack names count ("ataraxianbear"). */
export function pathTags(path: string): string[] {
  const parts = path.split("/").filter(Boolean);
  const file = parts.pop() ?? "";
  const out: string[] = [];
  for (const p of parts) for (const t of autoTags(p.toLowerCase().replace(/\s+/g, "_") + ".x")) if (!out.includes(t) && !/^(maps?|assets?|files?|images?|new folder|misc|other)$/.test(t)) out.push(t);
  for (const t of autoTags(file)) if (!out.includes(t)) out.push(t);
  return out.slice(0, 12);
}

export function guessUse(path: string, type: string, preset?: UseAs): UseAs {
  const p = path.toLowerCase();
  const kind = kindFromMime(type);
  if (/\.(dd2vtt|uvtt|df2vtt)$/.test(p)) return "map";
  if (kind === "audio") return "music";
  if (kind === "pdf") return "handout";
  if (/token|tokens/.test(p)) return "token";
  if (/portrait|npc|character|face|bust/.test(p)) return "portrait";
  if (/handout|letter|poster|note|scroll|wanted/.test(p)) return "handout";
  if (preset) return preset;
  if (/battle ?map|battlemap|encounter|dungeon|tavern|\d+x\d+|grid|cave|forest|camp|ruins?|crypt|temple|map/.test(p)) return "map";
  return "picture";
}

/** The type the browser gives is empty for .dd2vtt; fill it from the extension. */
export function fileType(path: string, type: string): string {
  if (type) return type;
  const ext = path.split(".").pop()?.toLowerCase() ?? "";
  return ({ png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", webp: "image/webp", gif: "image/gif", avif: "image/avif", svg: "image/svg+xml", mp3: "audio/mpeg", ogg: "audio/ogg", wav: "audio/wav", m4a: "audio/mp4", pdf: "application/pdf" } as Record<string, string>)[ext] ?? "";
}

/**
 * One row per file. When copies of the same map exist, the gridless one is kept and gridded
 * copies start unticked (the app draws its own grid), as do repeat copies at other sizes.
 */
export function planImport(files: InFile[], opts: { preset?: UseAs; skipCopies?: boolean } = {}): PlanRow[] {
  const groups = new Map<string, InFile[]>();
  for (const f of files) groups.set(copyKey(f.path), [...(groups.get(copyKey(f.path)) ?? []), f]);
  return files.map((f) => {
    const type = fileType(f.path, f.type);
    const file = f.path.split("/").pop() ?? f.path;
    const parts = f.path.split("/");
    parts.pop();
    const group = groups.get(copyKey(f.path)) ?? [];
    let skip: string | null = null;
    const supported = SUPPORTED.test(file);
    if (!supported) skip = /\.(wonderdraft_map|map)$/i.test(file) ? "Wonderdraft file: export a PNG from Wonderdraft first" : "Not a picture, sound, PDF or Dungeondraft file";
    else if (opts.skipCopies !== false && group.length > 1 && /^image\//.test(type)) {
      const hasGridless = group.some((g) => GRIDLESS.test(g.path.split("/").pop()!));
      if (hasGridless && GRIDDED.test(file) && !GRIDLESS.test(file)) skip = "Gridded copy (the gridless one is kept)";
      else {
        // Same look at another size: keep the biggest file once.
        const look = `${copyKey(f.path)}|${(file.match(/day|night|dusk|dawn|evening|morning/i)?.[0] ?? "").toLowerCase()}|${GRIDLESS.test(file) ? "gl" : GRIDDED.test(file) ? "g" : ""}`;
        const sameLook = group.filter((g) => {
          const n = g.path.split("/").pop()!;
          return `${copyKey(g.path)}|${(n.match(/day|night|dusk|dawn|evening|morning/i)?.[0] ?? "").toLowerCase()}|${GRIDLESS.test(n) ? "gl" : GRIDDED.test(n) ? "g" : ""}` === look;
        });
        if (sameLook.length > 1) {
          const biggest = sameLook.reduce((a, b) => (b.size > a.size ? b : a));
          if (biggest.path !== f.path) skip = "Smaller copy of the same map";
        }
      }
    }
    return {
      path: f.path,
      name: niceName(file),
      folder: parts.join("/").slice(-120),
      tags: pathTags(f.path),
      useAs: guessUse(f.path, type, opts.preset),
      skip,
      supported,
    };
  });
}

/** Extra tags for what a file is used as, so "token" and friends work in search and pickers. */
export function tagsForUse(useAs: UseAs, library: boolean): string[] {
  const t: string[] = [];
  if (useAs === "map") t.push("map");
  if (useAs === "token") t.push("token");
  if (useAs === "portrait") t.push("portrait");
  if (useAs === "handout") t.push("handout");
  if (useAs === "music") t.push("music");
  if (library) t.push("library");
  return t;
}

/** A rough size after shrinking, for the storage check before import (WebP is usually ~30–40% of a PNG/JPEG map). */
export function estimateBytes(size: number, type: string): number {
  if (!/^image\//.test(type)) return size;
  return Math.min(size, Math.round(size * 0.4));
}

/** Dungeondraft / Universal VTT export: the map picture and its grid. Null when the file isn't one. */
export function readVtt(json: unknown): { image: string; pxPerCell: number; cols: number; rows: number } | null {
  if (!json || typeof json !== "object") return null;
  const j = json as { image?: unknown; resolution?: { pixels_per_grid?: unknown; map_size?: { x?: unknown; y?: unknown } } };
  const ppg = Number(j.resolution?.pixels_per_grid);
  if (typeof j.image !== "string" || !j.image.length || !(ppg > 0)) return null;
  return { image: j.image.replace(/^data:image\/\w+;base64,/, ""), pxPerCell: ppg, cols: Number(j.resolution?.map_size?.x) || 0, rows: Number(j.resolution?.map_size?.y) || 0 };
}
