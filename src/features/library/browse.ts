// Library browse filters (T-12.11): read from the page's query string, written back as
// links. Pure, so the page and its tests share one reading.

import type { CompendiumKind } from "@/lib/supabase/types";

export const KINDS: { value: CompendiumKind; label: string; plural: string }[] =
  [
    { value: "creature", label: "Creature", plural: "Creatures" },
    { value: "spell", label: "Spell", plural: "Spells" },
    { value: "magic_item", label: "Magic item", plural: "Magic items" },
    { value: "equipment", label: "Equipment", plural: "Equipment" },
    { value: "rule", label: "Rule", plural: "Rules" },
    { value: "condition", label: "Condition", plural: "Conditions" },
    { value: "feat", label: "Feat", plural: "Feats" },
    { value: "species", label: "Species", plural: "Species" },
    { value: "background", label: "Background", plural: "Backgrounds" },
  ];

/** Library types sorted into groups for the type dropdown. */
export const KIND_GROUPS: { label: string; kinds: CompendiumKind[] }[] = [
  { label: "Monsters and magic", kinds: ["creature", "spell"] },
  { label: "Gear", kinds: ["magic_item", "equipment"] },
  { label: "Character options", kinds: ["species", "background", "feat"] },
  { label: "Rules", kinds: ["rule", "condition"] },
];

export const RARITIES = [
  "common",
  "uncommon",
  "rare",
  "very rare",
  "legendary",
  "artifact",
];

export const CRS = [
  0,
  0.125,
  0.25,
  0.5,
  ...Array.from({ length: 30 }, (_, i) => i + 1),
];

export const PAGE_SIZE = 50;

export type Filters = {
  q: string;
  kind: CompendiumKind | "";
  book: string;
  crMin: number | null;
  crMax: number | null;
  level: number | null;
  rarity: string;
  page: number;
};

type Params = Record<string, string | string[] | undefined>;

const one = (v: string | string[] | undefined) =>
  (Array.isArray(v) ? v[0] : v) ?? "";
const num = (v: string, ok: (n: number) => boolean) => {
  if (!v.trim()) return null;
  const n = Number(v);
  return Number.isFinite(n) && ok(n) ? n : null;
};

export function readFilters(sp: Params): Filters {
  const kind = one(sp.kind);
  const f: Filters = {
    q: one(sp.q).trim().slice(0, 100),
    kind: KINDS.some((k) => k.value === kind) ? (kind as CompendiumKind) : "",
    book: /^[0-9a-f-]{36}$/.test(one(sp.book)) ? one(sp.book) : "",
    crMin: num(one(sp.crMin), (n) => CRS.includes(n)),
    crMax: num(one(sp.crMax), (n) => CRS.includes(n)),
    level: num(one(sp.level), (n) => Number.isInteger(n) && n >= 0 && n <= 9),
    rarity: RARITIES.includes(one(sp.rarity)) ? one(sp.rarity) : "",
    page:
      num(one(sp.page), (n) => Number.isInteger(n) && n >= 1 && n <= 200) ?? 1,
  };
  // Filters only apply to the kind they belong to.
  if (f.kind !== "creature") f.crMin = f.crMax = null;
  if (f.kind !== "spell") f.level = null;
  if (f.kind !== "magic_item") f.rarity = "";
  return f;
}

/** Any filter beyond a plain text search: then the list comes from the table, not search. */
export function isBrowsing(f: Filters) {
  return !!(
    f.kind ||
    f.book ||
    f.crMin !== null ||
    f.crMax !== null ||
    f.level !== null ||
    f.rarity ||
    !f.q
  );
}

/** The query string for these filters with some changed; empty values drop out. */
export function hrefWith(
  f: Filters,
  change: Partial<Filters>,
  base = "/library",
): string {
  // A new type starts with no type-specific filters.
  const reset =
    "kind" in change
      ? { crMin: null, crMax: null, level: null, rarity: "" }
      : {};
  const next = { ...f, page: 1, ...reset, ...change };
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(next)) {
    if (v === null || v === "" || (k === "page" && v === 1)) continue;
    p.set(k, String(v));
  }
  const s = p.toString();
  return s ? `${base}?${s}` : base;
}

export function formatCr(cr: number | null) {
  if (cr === null) return "";
  return cr === 0.125
    ? "1/8"
    : cr === 0.25
      ? "1/4"
      : cr === 0.5
        ? "1/2"
        : String(cr);
}

/**
 * PostgREST filter for one rarity. Rarity text can list variants ("uncommon (+1), rare (+2),
 * or very rare (+3)"), so a value matches at the start or after ", " or "or ", never inside
 * another word ("rare" is not in "very rare"). `r` comes from RARITIES, so it is safe to quote.
 */
export function rarityFilter(r: string): string {
  return [`${r}%`, `%, ${r}%`, `% or ${r}%`]
    .map((p) => `rarity.ilike.${JSON.stringify(p)}`)
    .join(",");
}

/** The link that selects one entry beside the list, keeping the filters and page. */
export function selHref(f: Filters, id: string, base = "/library"): string {
  const h = hrefWith(f, { page: f.page }, base);
  return `${h}${h.includes("?") ? "&" : "?"}sel=${id}`;
}

/** The selected entry id from the query string, if it looks like one. */
export function readSel(sp: Params): string {
  const v = one(sp.sel);
  return /^[0-9a-f-]{36}$/.test(v) ? v : "";
}
