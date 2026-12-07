// Homebrew editors (F-12.02): a monster, spell or magic item as plain form fields, and back.
// Pure. The saved shapes match what "Import my PDFs" stores, so the Library, wiki embeds,
// encounters and the combat tracker read homebrew exactly like book entries.

import type { ItemCard, SpellCard } from "./entry";
import { toItemCard, toSpellCard } from "./entry";
import { ABILITIES, abilityTitle, armorClass, saves, skills, type Ability, type MonsterData } from "./monster";
import { crRow } from "./scaling";

export type MonsterForm = {
  name: string;
  size: string;
  type: string;
  alignment: string;
  ac: string;
  hp: string;
  hitDice: string;
  speed: string;
  str: string;
  dex: string;
  con: string;
  int: string;
  wis: string;
  cha: string;
  saves: string;
  skills: string;
  vulnerabilities: string;
  resistances: string;
  immunities: string;
  conditionImmunities: string;
  senses: string;
  languages: string;
  cr: string;
  traits: string;
  actions: string;
  bonusActions: string;
  reactions: string;
  legendary: string;
};

export const SIZES = ["Tiny", "Small", "Medium", "Large", "Huge", "Gargantuan"];

const ABBR: Record<string, string> = { str: "str", dex: "dex", con: "con", int: "int", wis: "wis", cha: "cha" };
const LONG: Record<string, string> = { strength: "str", dexterity: "dex", constitution: "con", intelligence: "int", wisdom: "wis", charisma: "cha" };

/** "1/4" → 0.25; "" → null. */
export function readCr(raw: string | number | null | undefined): number | null {
  if (typeof raw === "number") return Number.isFinite(raw) ? raw : null;
  const s = String(raw ?? "").trim();
  if (!s) return null;
  const frac = s.match(/^(\d+)\s*\/\s*(\d+)$/);
  if (frac) return Number(frac[1]) / Number(frac[2]);
  const n = Number(s);
  return Number.isFinite(n) && n >= 0 && n <= 30 ? n : null;
}

const crText = (cr: number | null | undefined) => (cr === null || cr === undefined ? "" : cr === 0.125 ? "1/8" : cr === 0.25 ? "1/4" : cr === 0.5 ? "1/2" : String(cr));

const signedText = (n: number) => (n >= 0 ? `+${n}` : String(n));
const titleCase = (s: string) => s.replace(/(^|[\s-])[a-z]/g, (c) => c.toUpperCase());

/** "Dex +4, Wis +2" ↔ { dex: 4, wis: 2 }. Skills keep their names ("Stealth +6"). */
export function readBonuses(text: string, abilities = false): Record<string, number> {
  const out: Record<string, number> = {};
  for (const part of text.split(/[,;\n]/)) {
    const m = part.trim().match(/^(.+?)\s*([+-−]\s*\d+)$/);
    if (!m) continue;
    const key = m[1].trim();
    const val = Number(m[2].replace(/\s/g, "").replace("−", "-"));
    if (abilities) {
      const k = ABBR[key.toLowerCase().slice(0, 3)] ?? LONG[key.toLowerCase()];
      if (k) out[k] = val;
    } else out[titleCase(key.toLowerCase())] = val;
  }
  return out;
}

export const formatBonuses = (r: Record<string, number>, abilities = false) =>
  Object.entries(r)
    .map(([k, v]) => `${abilities ? titleCase(k.slice(0, 3)) : k} ${signedText(v)}`)
    .join(", ");

/** "30 ft., fly 60 ft. (hover)" ↔ { walk: "30 ft.", fly: "60 ft.", hover: true }. */
export function readSpeed(text: string): Record<string, string | boolean> {
  const out: Record<string, string | boolean> = {};
  for (const raw of text.split(",")) {
    const part = raw.trim();
    if (!part) continue;
    if (/\(hover\)/i.test(part)) out.hover = true;
    const clean = part.replace(/\s*\(hover\)/i, "");
    const m = clean.match(/^([a-z]+)\s+(\d.*)$/i);
    if (m) out[m[1].toLowerCase()] = m[2];
    else out.walk = clean;
  }
  return out;
}

export function formatSpeed(s: Record<string, string | boolean> | undefined): string {
  return Object.entries(s ?? {})
    .filter(([k]) => k !== "hover")
    .map(([k, v]) => (k === "walk" ? String(v) : `${k} ${v}${k === "fly" && s?.hover ? " (hover)" : ""}`))
    .join(", ");
}

/** "Darkvision 60 ft., Passive Perception 12" ↔ { darkvision: "60 ft.", passive_perception: 12 }. */
export function readSenses(text: string): Record<string, string | number> {
  const out: Record<string, string | number> = {};
  for (const raw of text.split(/[,;]/)) {
    const part = raw.trim();
    const pp = part.match(/^passive perception\s+(\d+)$/i);
    if (pp) out.passive_perception = Number(pp[1]);
    else {
      const m = part.match(/^([a-z ]+?)\s+(\d.*)$/i);
      if (m) out[m[1].toLowerCase().replace(/\s+/g, "_")] = m[2];
    }
  }
  return out;
}

export function formatSenses(s: Record<string, string | number> | undefined): string {
  const e = Object.entries(s ?? {});
  const rest = e.filter(([k]) => k !== "passive_perception").map(([k, v]) => `${titleCase(k.replace(/_/g, " "))} ${v}`);
  if (s?.passive_perception !== undefined) rest.push(`Passive Perception ${s.passive_perception}`);
  return rest.join(", ");
}

/** Abilities as paragraphs: "Name. What it does." separated by blank lines. */
export function readAbilities(text: string): Ability[] {
  return text
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p) => {
      const m = p.match(/^(.{1,80}?)\.\s+([\s\S]+)$/);
      return m ? { name: m[1].trim(), desc: m[2].trim() } : { name: p.split("\n")[0].slice(0, 80), desc: p.split("\n").slice(1).join("\n").trim() };
    });
}

/** One paragraph per ability. Recharge and per-day limits kept only in `usage` go into the name ("Fire Breath (Recharge 5–6)") so a copy keeps them. */
export const formatAbilities = (list: Ability[] | undefined) => (list ?? []).map((a) => `${abilityTitle(a).replace(/\.$/, "")}. ${a.desc}`).join("\n\n");

const listText = (v: (string | { name: string })[] | undefined) => (v ?? []).map((x) => (typeof x === "string" ? x : x.name)).join(", ");
const readList = (t: string) =>
  t
    .split(/[,;]/)
    .map((s) => s.trim())
    .filter(Boolean);

/** A blank monster form, CR 1, Medium. */
export function blankMonster(): MonsterForm {
  return {
    name: "",
    size: "Medium",
    type: "Humanoid",
    alignment: "Neutral",
    ac: "13",
    hp: "30",
    hitDice: "5d8+5",
    speed: "30 ft.",
    str: "10",
    dex: "10",
    con: "10",
    int: "10",
    wis: "10",
    cha: "10",
    saves: "",
    skills: "",
    vulnerabilities: "",
    resistances: "",
    immunities: "",
    conditionImmunities: "",
    senses: "Passive Perception 10",
    languages: "Common",
    cr: "1",
    traits: "",
    actions: "",
    bonusActions: "",
    reactions: "",
    legendary: "",
  };
}

/** Any stored creature (SRD, import or homebrew) into form fields. */
export function monsterToForm(m: MonsterData): MonsterForm {
  const num = (v: number | null | undefined) => (v === null || v === undefined ? "" : String(v));
  return {
    name: m.name ?? "",
    size: m.size ?? "",
    type: [m.type ? titleCase(m.type) : "", m.subtype ? `(${m.subtype})` : ""].filter(Boolean).join(" "),
    alignment: m.alignment ?? "",
    ac: num(armorClass(m)),
    hp: num(m.hit_points),
    hitDice: m.hit_points_roll ?? m.hit_dice ?? "",
    speed: formatSpeed(m.speed),
    str: num(m.strength),
    dex: num(m.dexterity),
    con: num(m.constitution),
    int: num(m.intelligence),
    wis: num(m.wisdom),
    cha: num(m.charisma),
    saves: formatBonuses(saves(m), true),
    skills: formatBonuses(skills(m)),
    vulnerabilities: listText(m.damage_vulnerabilities),
    resistances: listText(m.damage_resistances),
    immunities: listText(m.damage_immunities),
    conditionImmunities: listText(m.condition_immunities),
    senses: formatSenses(m.senses),
    languages: m.languages ?? "",
    cr: crText(m.challenge_rating),
    traits: formatAbilities(m.special_abilities),
    actions: formatAbilities(m.actions),
    bonusActions: formatAbilities(m.bonus_actions),
    reactions: formatAbilities(m.reactions),
    legendary: formatAbilities(m.legendary_actions),
  };
}

const score = (s: string) => {
  const n = Number(s);
  return s.trim() && Number.isFinite(n) ? Math.max(1, Math.min(30, Math.round(n))) : null;
};

/** Form fields into the stored creature shape. XP and proficiency bonus follow the CR. */
export function formToMonster(f: MonsterForm): MonsterData {
  const cr = readCr(f.cr);
  const row = cr === null ? null : crRow(cr);
  const typeMatch = f.type.trim().match(/^([^(]+?)\s*(?:\(([^)]*)\))?$/);
  const ac = Number(f.ac);
  const hp = Number(f.hp);
  const m: MonsterData = {
    name: f.name.trim(),
    size: f.size.trim() || undefined,
    type: typeMatch?.[1]?.trim() || undefined,
    subtype: typeMatch?.[2]?.trim() || undefined,
    alignment: f.alignment.trim() || undefined,
    armor_class: f.ac.trim() && Number.isFinite(ac) ? [{ value: Math.round(ac) }] : [],
    hit_points: f.hp.trim() && Number.isFinite(hp) ? Math.round(hp) : null,
    hit_dice: f.hitDice.trim() || undefined,
    hit_points_roll: f.hitDice.trim() || undefined,
    speed: readSpeed(f.speed),
    strength: score(f.str),
    dexterity: score(f.dex),
    constitution: score(f.con),
    intelligence: score(f.int),
    wisdom: score(f.wis),
    charisma: score(f.cha),
    saving_throws: readBonuses(f.saves, true),
    skills: readBonuses(f.skills),
    damage_vulnerabilities: readList(f.vulnerabilities),
    damage_resistances: readList(f.resistances),
    damage_immunities: readList(f.immunities),
    condition_immunities: readList(f.conditionImmunities),
    senses: readSenses(f.senses),
    languages: f.languages.trim() || undefined,
    challenge_rating: cr,
    xp: row?.xp ?? null,
    proficiency_bonus: row?.prof ?? null,
    special_abilities: readAbilities(f.traits),
    actions: readAbilities(f.actions),
    bonus_actions: readAbilities(f.bonusActions),
    reactions: readAbilities(f.reactions),
    legendary_actions: readAbilities(f.legendary),
  };
  return m;
}

/** What the DM should fix before saving. Empty when it's good to go. */
export function monsterProblems(f: MonsterForm): string[] {
  const out: string[] = [];
  if (!f.name.trim()) out.push("Give it a name.");
  if (readCr(f.cr) === null) out.push("Challenge rating should be 0–30 or a fraction like 1/4.");
  if (!f.ac.trim() || !Number.isFinite(Number(f.ac))) out.push("Armor Class should be a number.");
  if (!f.hp.trim() || !Number.isFinite(Number(f.hp))) out.push("Hit Points should be a number.");
  for (const [abbr] of ABILITIES) {
    const v = f[abbr.toLowerCase() as "str"];
    if (v.trim() && score(v) === null) out.push(`${abbr} should be a number.`);
  }
  return out;
}

// Spells and items: the editor works on the same card shape the Library shows.

export const blankSpell = (): SpellCard => ({
  name: "",
  level: 1,
  school: "Evocation",
  classes: [],
  casting_time: "Action",
  ritual: false,
  range: "60 feet",
  components: ["V", "S"],
  material: "",
  duration: "Instantaneous",
  concentration: false,
  description: "",
  higher_level: "",
});

export const blankItem = (): ItemCard => ({ name: "", category: "Wondrous Item", rarity: "Uncommon", attunement: false, attunement_by: "", description: "" });

/** The duration without a leading "Concentration, ", which the card adds back. */
export const spellToForm = (d: Record<string, unknown>): SpellCard => {
  const s = toSpellCard(d);
  return { ...s, duration: s.duration.replace(/^Concentration,\s*(up to\s*)?/i, (_, upTo) => (upTo ? "Up to " : "")) };
};
export const itemToForm = (d: Record<string, unknown>): ItemCard => toItemCard(d);

export function spellProblems(s: SpellCard): string[] {
  const out: string[] = [];
  if (!s.name.trim()) out.push("Give it a name.");
  if (s.level === null || s.level < 0 || s.level > 9) out.push("Level should be 0 (cantrip) to 9.");
  if (!s.school.trim()) out.push("Pick a school.");
  if (!s.description.trim()) out.push("Say what the spell does.");
  return out;
}

export function itemProblems(i: ItemCard): string[] {
  const out: string[] = [];
  if (!i.name.trim()) out.push("Give it a name.");
  if (!i.category.trim()) out.push("Say what kind of item it is.");
  if (!i.rarity.trim()) out.push("Pick a rarity.");
  if (!i.description.trim()) out.push("Say what the item does.");
  return out;
}

// JSON import (T-12.02.05): 5e-bits (the SRD shape) and Open5e.

export type HomebrewKind = "creature" | "spell" | "magic_item";
export type Imported = { kind: HomebrewKind; name: string; data: Record<string, unknown> };

const str = (v: unknown) => (typeof v === "string" ? v : v === null || v === undefined ? "" : String(v));
const ORDINAL = /^(\d)(?:st|nd|rd|th)/i;

function spellLevel(v: unknown, cantrip: boolean): number | null {
  if (typeof v === "number") return v;
  const s = str(v);
  if (cantrip || /cantrip/i.test(s)) return 0;
  const m = s.match(ORDINAL) ?? s.match(/^(\d)$/);
  return m ? Number(m[1]) : null;
}

/** One JSON object into a kind and the stored shape, or null when it isn't a monster, spell or item. */
export function normalizeEntry(o: Record<string, unknown>): Imported | null {
  const name = str(o.name).trim();
  if (!name) return null;
  if ("challenge_rating" in o || "cr" in o || "armor_class" in o || "hit_points" in o) {
    const m: MonsterData = { ...(o as MonsterData), name };
    m.challenge_rating = readCr((o.challenge_rating ?? o.cr) as string | number);
    if (typeof o.armor_class === "number") m.armor_class = [{ value: o.armor_class, type: str(o.armor_desc) || undefined }];
    if (typeof o.speed === "object" && o.speed) m.speed = Object.fromEntries(Object.entries(o.speed as Record<string, unknown>).map(([k, v]) => [k, typeof v === "number" ? `${v} ft.` : (v as string | boolean)]));
    if (typeof o.senses === "string") m.senses = readSenses(o.senses);
    if (typeof o.damage_resistances === "string") m.damage_resistances = readList(o.damage_resistances);
    if (typeof o.damage_immunities === "string") m.damage_immunities = readList(o.damage_immunities);
    if (typeof o.damage_vulnerabilities === "string") m.damage_vulnerabilities = readList(o.damage_vulnerabilities);
    if (typeof o.condition_immunities === "string") m.condition_immunities = readList(o.condition_immunities);
    // Open5e keeps saves as strength_save … and skills as an object.
    const sv: Record<string, number> = { ...(m.saving_throws ?? {}) };
    for (const [long, k] of Object.entries(LONG)) if (typeof o[`${long}_save`] === "number") sv[k] = o[`${long}_save`] as number;
    if (Object.keys(sv).length) m.saving_throws = sv;
    if (o.skills && typeof o.skills === "object") m.skills = Object.fromEntries(Object.entries(o.skills as Record<string, number>).map(([k, v]) => [titleCase(k), v]));
    if (Array.isArray(o.special_abilities)) m.special_abilities = o.special_abilities as Ability[];
    if (m.challenge_rating !== null && m.challenge_rating !== undefined) {
      const row = crRow(m.challenge_rating);
      m.xp ??= row.xp;
      m.proficiency_bonus ??= row.prof;
    }
    return { kind: "creature", name, data: m as unknown as Record<string, unknown> };
  }
  if ("school" in o && ("level" in o || "level_int" in o)) {
    const desc = Array.isArray(o.desc) ? o.desc.join("\n\n") : str(o.desc ?? o.description);
    const higher = Array.isArray(o.higher_level) ? o.higher_level.join("\n\n") : str(o.higher_level);
    const comps = Array.isArray(o.components) ? o.components.map(str) : readList(str(o.components));
    const card: SpellCard = {
      name,
      level: spellLevel(o.level_int ?? o.level, /cantrip/i.test(str(o.level))),
      school: titleCase(str(typeof o.school === "object" && o.school ? (o.school as { name?: unknown }).name : o.school).toLowerCase()),
      classes: Array.isArray(o.classes) ? o.classes.map((c) => str(typeof c === "object" && c ? (c as { name?: unknown }).name : c)) : readList(str(o.dnd_class ?? o.classes)),
      casting_time: str(o.casting_time),
      ritual: o.ritual === true || /^yes$/i.test(str(o.ritual)),
      range: str(o.range),
      components: comps.map((c) => c.trim().toUpperCase()).filter((c) => ["V", "S", "M"].includes(c)),
      material: str(o.material),
      duration: str(o.duration),
      concentration: o.concentration === true || /^yes$/i.test(str(o.concentration)),
      description: desc,
      higher_level: higher,
    };
    return { kind: "spell", name, data: card };
  }
  if ("rarity" in o) {
    const rarity = str(typeof o.rarity === "object" && o.rarity ? (o.rarity as { name?: unknown }).name : o.rarity);
    const desc = Array.isArray(o.desc) ? o.desc.join("\n\n") : str(o.desc ?? o.description);
    const attune = str(o.requires_attunement ?? o.attunement);
    const card: ItemCard = {
      name,
      category: str(o.type ?? o.category ?? (typeof o.equipment_category === "object" && o.equipment_category ? (o.equipment_category as { name?: unknown }).name : "")) || "Wondrous Item",
      rarity: titleCase(rarity.toLowerCase()),
      attunement: o.attunement === true || /requires attunement/i.test(attune),
      attunement_by: (attune.match(/requires attunement\s*(by .+)$/i)?.[1] ?? "").replace(/\)$/, ""),
      description: desc,
    };
    return { kind: "magic_item", name, data: card };
  }
  return null;
}

/** A pasted JSON file: one entry, a list, or an Open5e page ({ results: [...] }). */
export function parseHomebrewJson(text: string): { entries: Imported[]; skipped: number } | { error: string } {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { error: "That isn't valid JSON." };
  }
  const list = Array.isArray(raw) ? raw : raw && typeof raw === "object" && Array.isArray((raw as { results?: unknown }).results) ? (raw as { results: unknown[] }).results : [raw];
  const entries: Imported[] = [];
  let skipped = 0;
  for (const o of list.slice(0, 500)) {
    const e = o && typeof o === "object" ? normalizeEntry(o as Record<string, unknown>) : null;
    if (e) entries.push(e);
    else skipped++;
  }
  if (!entries.length) return { error: "No monsters, spells or items found in that JSON." };
  return { entries, skipped };
}

/** Item types the editor offers. Weapons and armor name their base item in brackets. */
export const ITEM_TYPES = ["Weapon", "Armor", "Wondrous Item", "Potion", "Ring", "Rod", "Scroll", "Staff", "Wand"];

/** "Weapon (Longsword)" → { base: "Weapon", which: "Longsword" }; "Wondrous Item" → which "". */
export function splitItemType(category: string): { base: string; which: string } {
  const m = category.trim().match(/^([^(]+?)\s*\(([^)]*)\)\s*$/);
  return m ? { base: m[1].trim(), which: m[2].trim() } : { base: category.trim(), which: "" };
}

export const joinItemType = (base: string, which: string) => (which.trim() ? `${base} (${which.trim()})` : base);

/** Weapons with rules in the 2024 core rules (SRD 5.2.1), for the "Which weapon?" picker. */
export const WEAPONS = [
  "Club", "Dagger", "Greatclub", "Handaxe", "Javelin", "Light Hammer", "Mace", "Quarterstaff", "Sickle", "Spear",
  "Dart", "Light Crossbow", "Shortbow", "Sling",
  "Battleaxe", "Flail", "Glaive", "Greataxe", "Greatsword", "Halberd", "Lance", "Longsword", "Maul", "Morningstar",
  "Pike", "Rapier", "Scimitar", "Shortsword", "Trident", "Warhammer", "War Pick", "Whip",
  "Blowgun", "Hand Crossbow", "Heavy Crossbow", "Longbow", "Musket", "Pistol",
] as const;

/** Armor with rules in the 2024 core rules (SRD 5.2.1), for the "Which armor?" picker. */
export const ARMORS = [
  "Padded", "Leather", "Studded Leather", "Hide", "Chain Shirt", "Scale Mail", "Breastplate", "Half Plate",
  "Ring Mail", "Chain Mail", "Splint", "Plate", "Shield",
] as const;

/** Generic picks magic items use, like "Weapon (Any Sword)". */
export const ANY_WEAPON = ["Any", "Any Simple", "Any Martial", "Any Sword", "Any Axe", "Any Ammunition"] as const;
export const ANY_ARMOR = ["Any", "Any Light", "Any Medium", "Any Heavy"] as const;
