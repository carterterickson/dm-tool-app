// Compendium entries as the wiki shows them (T-12.10): one shape per kind, whatever
// format the row was stored in. Pure.
//   5e-bits-2024     the SRD 5.2.1 rows
//   dm-tool-import   entries the DM's PDF importer saved
//   book-ref         an index row from the DM's book (name and page), maybe with srd_id

export type { CompendiumKind } from "@/lib/supabase/types";
import type { CompendiumKind } from "@/lib/supabase/types";
import { EMBED } from "@/lib/markdown";

export type SpellCard = {
  name: string;
  level: number | null;
  school: string;
  classes: string[];
  casting_time: string;
  ritual: boolean;
  range: string;
  components: string[];
  material: string;
  duration: string;
  concentration: boolean;
  description: string;
  higher_level: string;
};

export type ItemCard = {
  name: string;
  category: string;
  rarity: string;
  attunement: boolean;
  attunement_by: string;
  description: string;
};

/** A row of compendium_entries, with its source's title. */
export type CompendiumRow = {
  id: string;
  kind: CompendiumKind;
  name: string;
  summary: string;
  data: Record<string, unknown>;
  data_format: string;
  source: string;
};

/** Embed kinds in wiki text: `[[stat:Goblin]]`, `[[spell:Fireball]]`, `[[item:Bag of Holding]]`. */
export const EMBED_KIND: Record<string, CompendiumKind> = {
  stat: "creature",
  spell: "spell",
  item: "magic_item",
};

export const KIND_LABEL: Record<CompendiumKind, string> = {
  creature: "Creature",
  spell: "Spell",
  magic_item: "Magic item",
  equipment: "Equipment",
  condition: "Condition",
  feat: "Feat",
  background: "Background",
  species: "Species",
  rule: "Rule",
};

const nameOf = (v: unknown) =>
  typeof v === "string"
    ? v
    : String((v as { name?: unknown } | null)?.name ?? "");
const list = (v: unknown) =>
  Array.isArray(v) ? v.map(nameOf).filter(Boolean) : [];
const titleCase = (s: string) =>
  s.replace(/(^|\s)[a-z]/g, (c) => c.toUpperCase());

export function toSpellCard(d: Record<string, unknown>): SpellCard {
  const text = String(d.description ?? d.desc ?? "");
  // The SRD keeps the higher-level paragraph inside the description.
  const [body, ...rest] = String(d.higher_level ?? "")
    ? [text]
    : text.split(
        /\n\s*(?=(?:Cantrip Upgrade|Using a Higher-Level Spell Slot)\.)/,
      );
  const conc = d.concentration === true;
  const dur = String(d.duration ?? "");
  return {
    name: String(d.name ?? ""),
    level: typeof d.level === "number" ? d.level : null,
    school: titleCase(nameOf(d.school)),
    classes: list(d.classes),
    casting_time: String(d.casting_time ?? ""),
    ritual: d.ritual === true,
    range: String(d.range ?? "").split(/\s*Components?:/i)[0],
    components: Array.isArray(d.components) ? d.components.map(String) : [],
    material: String(d.material ?? ""),
    duration:
      conc && !/^Concentration/i.test(dur) ? `Concentration, ${dur}` : dur,
    concentration: conc,
    description: body.trim(),
    higher_level: String(d.higher_level ?? "") || rest.join("\n").trim(),
  };
}

export function toItemCard(d: Record<string, unknown>): ItemCard {
  if (typeof d.desc === "string") {
    // SRD: the first line of desc is the type line ("Wondrous Item").
    const [first, ...rest] = d.desc.split("\n");
    return {
      name: String(d.name ?? ""),
      category: first.trim(),
      rarity: titleCase(nameOf(d.rarity)),
      attunement: d.attunement === true || /requires attunement/i.test(first),
      attunement_by: "",
      description: rest.join("\n").trim(),
    };
  }
  return {
    name: String(d.name ?? ""),
    category: String(d.category ?? ""),
    rarity: titleCase(String(d.rarity ?? "")),
    attunement: d.attunement === true,
    attunement_by: String(d.attunement_by ?? ""),
    description: String(d.description ?? ""),
  };
}

/** "Level 3 Evocation", "Evocation cantrip", plus "(ritual)". */
export function spellLine(s: SpellCard): string {
  const base =
    s.level === 0
      ? `${s.school} cantrip`
      : `Level ${s.level ?? "?"} ${s.school}`.trim();
  return s.ritual ? `${base} (ritual)` : base;
}

/** "Wondrous Item, Uncommon (requires attunement by a wizard)". */
export function itemLine(i: ItemCard): string {
  const att = i.attunement
    ? ` (requires attunement${i.attunement_by ? ` ${i.attunement_by}` : ""})`
    : "";
  return `${[i.category, i.rarity].filter(Boolean).join(", ")}${att}`;
}

/** A book index row names its page and, when the SRD prints the same entry, the SRD row. */
export function bookRef(row: Pick<CompendiumRow, "data" | "data_format">) {
  if (row.data_format !== "book-ref") return null;
  const page =
    typeof row.data.book_page === "number" ? row.data.book_page : null;
  const srdId = typeof row.data.srd_id === "string" ? row.data.srd_id : null;
  return { page, srdId };
}

/**
 * Which of several rows with the same name to show: an entry from the DM's own book with
 * full text, then the SRD, then a book index row (shown with the SRD's text when it has one).
 */
export function pickRow<
  T extends Pick<CompendiumRow, "data_format" | "source">,
>(rows: T[]): T | undefined {
  const score = (r: T) =>
    r.data_format === "book-ref" ? 2 : r.data_format === "5e-bits-2024" ? 1 : 0;
  return [...rows].sort((a, b) => score(a) - score(b))[0];
}

/**
 * A compendium entry ready to show in the wiki (T-12.10). `data` is what to render: the
 * row's own data, or the SRD's copy for a book index row; null when only the name and
 * page are known. RLS limits rows to the SRD and the DM's own books.
 */
export type ShownEntry = {
  id: string;
  kind: CompendiumKind;
  name: string;
  summary: string;
  source: string;
  data: Record<string, unknown> | null;
};

/** Rules, conditions, equipment, feats, species and backgrounds: their text and key facts. */
export type GenericCard = {
  name: string;
  facts: [string, string][];
  description: string;
};

export function toGenericCard(d: Record<string, unknown>): GenericCard {
  const facts: [string, string][] = [];
  const add = (k: string, v: unknown) => {
    const t = Array.isArray(v)
      ? list(v).join(", ")
      : typeof v === "object" && v
        ? nameOf(v)
        : String(v ?? "");
    if (t.trim()) facts.push([k, t]);
  };
  // Equipment: what it is, then what it does at the table, then cost and weight.
  const cats = list(d.equipment_categories);
  if (cats.length) add("Category", cats[0]);
  const ac = d.armor_class as { base?: number; dex_bonus?: boolean; max_bonus?: number } | undefined;
  if (ac?.base !== undefined)
    add(
      "Armor class",
      cats.includes("Shields")
        ? `+${ac.base}`
        : `${ac.base}${ac.dex_bonus ? ` + Dex modifier${ac.max_bonus ? ` (max ${ac.max_bonus})` : ""}` : ""}`,
    );
  const dmg = (x: unknown) => {
    const v = x as { damage_dice?: string; damage_type?: unknown } | undefined;
    return v?.damage_dice ? `${v.damage_dice} ${nameOf(v.damage_type).toLowerCase()}`.trim() : "";
  };
  add("Damage", dmg(d.damage));
  add("Two-handed", dmg(d.two_handed_damage));
  const range = d.range as { normal?: number; long?: number } | undefined;
  if (range?.long) add("Range", `${range.normal}/${range.long} ft.`);
  add("Properties", d.properties);
  add("Mastery", d.mastery);
  if (typeof d.str_minimum === "number" && d.str_minimum > 0) add("Strength", `${d.str_minimum} needed`);
  if (d.stealth_disadvantage === true) add("Stealth", "Disadvantage");
  if (d.don_time) add("Put on", `${d.don_time}, take off ${d.doff_time ?? "?"}`);
  const cost = d.cost as { quantity?: number; unit?: string } | undefined;
  if (cost?.quantity !== undefined)
    add("Cost", `${cost.quantity} ${cost.unit ?? ""}`.trim());
  if (d.weight !== undefined) add("Weight", `${d.weight} lb.`);
  add("Type", d.type);
  add("Size", d.size);
  if (d.speed !== undefined)
    add("Speed", typeof d.speed === "number" ? `${d.speed} feet` : d.speed);
  const pre = d.prerequisites as { minimum_level?: number } | undefined;
  if (pre?.minimum_level) add("Prerequisite", `Level ${pre.minimum_level}+`);
  add("Feat", d.feat);
  add("Proficiencies", d.proficiencies);
  add("Traits", d.traits);
  add("Subspecies", list(d.subspecies).map((x) => x.replace(/^[^:]+: /, "")));
  add("Repeatable", d.repeatable);
  const text = d.description ?? d.desc ?? "";
  return {
    name: String(d.name ?? ""),
    facts,
    description: Array.isArray(text)
      ? text.map(String).join("\n")
      : String(text),
  };
}

const EMBED_TAG: Partial<Record<CompendiumKind, string>> = {
  creature: "stat",
  spell: "spell",
  magic_item: "item",
};

/**
 * Whether wiki text uses this entry: a `lib:<id>` mention, or an embed line of its kind and
 * name, spaced the way the wiki's parser accepts (`[[spell: Fireball ]]`).
 */
export function usesEntry(
  e: { id: string; kind: CompendiumKind; name: string },
  texts: string[],
): boolean {
  const tag = EMBED_TAG[e.kind];
  const name = e.name.trim().toLowerCase();
  return texts.some(
    (t) =>
      t.includes(`lib:${e.id}`) ||
      (!!tag &&
        t.split("\n").some((line) => {
          const m = line.match(EMBED);
          return (
            !!m &&
            m[1].toLowerCase() === tag &&
            m[2].trim().toLowerCase() === name
          );
        })),
  );
}

/** Largest picture kept on an entry, as a data URL (about 300 KB of image). */
export const MAX_IMAGE_CHARS = 400_000;

/** An entry's own picture: a small inline WebP, JPEG or PNG data URL, else undefined. */
export function safeImage(v: unknown): string | undefined {
  return typeof v === "string" && v.length <= MAX_IMAGE_CHARS && /^data:image\/(webp|jpeg|png);base64,[A-Za-z0-9+/]+=*$/.test(v) ? v : undefined;
}
