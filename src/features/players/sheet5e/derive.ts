// The math of a D&D 5e (2024) sheet: everything that follows from species, class, level, background
// and ability scores. Pure functions, so the server, the page and the tests all agree.
import { z } from "zod";
import { formatSaves } from "../aids";
import { ARMOR, BACKGROUNDS, CLASSES, SPECIES, SPELLS } from "./srd.gen";
import type { Ability, Attack, Note, Sheet5e, SrdClass } from "./types";

export const ABILITIES: { key: Ability; label: string; name: string }[] = [
  { key: "str", label: "STR", name: "Strength" },
  { key: "dex", label: "DEX", name: "Dexterity" },
  { key: "con", label: "CON", name: "Constitution" },
  { key: "int", label: "INT", name: "Intelligence" },
  { key: "wis", label: "WIS", name: "Wisdom" },
  { key: "cha", label: "CHA", name: "Charisma" },
];

export const SKILLS: { name: string; ability: Ability }[] = [
  { name: "Acrobatics", ability: "dex" },
  { name: "Animal Handling", ability: "wis" },
  { name: "Arcana", ability: "int" },
  { name: "Athletics", ability: "str" },
  { name: "Deception", ability: "cha" },
  { name: "History", ability: "int" },
  { name: "Insight", ability: "wis" },
  { name: "Intimidation", ability: "cha" },
  { name: "Investigation", ability: "int" },
  { name: "Medicine", ability: "wis" },
  { name: "Nature", ability: "int" },
  { name: "Perception", ability: "wis" },
  { name: "Performance", ability: "cha" },
  { name: "Persuasion", ability: "cha" },
  { name: "Religion", ability: "int" },
  { name: "Sleight of Hand", ability: "dex" },
  { name: "Stealth", ability: "dex" },
  { name: "Survival", ability: "wis" },
];

/** The 2024 conditions, for the conditions picker. */
export const CONDITIONS = [
  "Blinded", "Charmed", "Deafened", "Frightened", "Grappled", "Incapacitated", "Invisible",
  "Paralyzed", "Petrified", "Poisoned", "Prone", "Restrained", "Stunned", "Unconscious",
];

export const mod = (score: number) => Math.floor((score - 10) / 2);
export const signed = (n: number) => `${n >= 0 ? "+" : ""}${n}`;
export const profBonus = (level: number) => 2 + Math.floor((Math.min(20, Math.max(1, level)) - 1) / 4);

const ab = z.enum(["str", "dex", "con", "int", "wis", "cha"]);
const txt = (n: number) => z.string().max(n).catch("");
const int = (lo: number, hi: number, d: number) => z.coerce.number().int().min(lo).max(hi).catch(d);
const note = z.object({ name: txt(120), text: txt(600) });

/** Reads a saved sheet (or junk) into a whole, safe sheet. Unknown keys are dropped. */
export const sheetSchema = z.object({
  v: z.literal(1).catch(1),
  species: txt(60),
  sub: txt(60),
  size: txt(20),
  cls: txt(40),
  level: int(1, 20, 1),
  subclass: txt(60),
  background: txt(60),
  alignment: txt(40),
  scores: z.object(Object.fromEntries(ABILITIES.map((a) => [a.key, int(1, 30, 10)])) as Record<Ability, z.ZodCatch<z.ZodCoercedNumber>>).catch({ str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 }),
  skills: z.record(z.string().max(40), z.union([z.literal(1), z.literal(2)])).catch({}),
  set: z.object({ ac: txt(4).optional(), hp_max: txt(4).optional(), init: txt(4).optional(), speed: txt(4).optional(), passive: txt(4).optional(), save_str: txt(4).optional(), save_dex: txt(4).optional(), save_con: txt(4).optional(), save_int: txt(4).optional(), save_wis: txt(4).optional(), save_cha: txt(4).optional() }).catch({}),
  armor: txt(60),
  shield: z.boolean().catch(false),
  hp: z.coerce.number().int().min(-999).max(9999).nullable().catch(null),
  temp: int(0, 999, 0),
  hitDiceUsed: int(0, 20, 0),
  death: z.object({ ok: int(0, 3, 0), fail: int(0, 3, 0) }).catch({ ok: 0, fail: 0 }),
  inspiration: z.boolean().catch(false),
  exhaustion: int(0, 6, 0),
  conditions: z.array(txt(30)).max(20).catch([]),
  attacks: z.array(z.object({ name: txt(80), ability: z.union([ab, z.literal("spell")]).catch("str"), prof: z.boolean().catch(true), dice: txt(30), type: txt(30), range: txt(40), notes: txt(200) })).max(30).catch([]),
  spells: z.array(z.object({ name: txt(80), level: int(0, 9, 0), source: txt(60) })).max(120).catch([]),
  slotsUsed: z.array(int(0, 9, 0)).max(9).catch([]),
  uses: z.record(z.string().max(80), int(0, 999, 0)).catch({}),
  feats: z.array(note).max(30).catch([]),
  extraFeatures: z.array(note).max(40).catch([]),
  languages: txt(300),
  otherProfs: txt(500),
  gear: z.array(z.object({ name: txt(80), qty: int(0, 9999, 1), note: txt(120), equipped: z.boolean().optional().catch(undefined) })).max(80).catch([]),
  coins: z.object({ cp: int(0, 999999, 0), sp: int(0, 999999, 0), ep: int(0, 999999, 0), gp: int(0, 999999, 0), pp: int(0, 999999, 0) }).catch({ cp: 0, sp: 0, ep: 0, gp: 0, pp: 0 }),
  attuned: z.array(txt(80)).max(3).catch([]),
  /** Quick notes on the sheet (Carter, Dec 9). */
  notes: txt(4000),
});

export function readSheet(json: unknown): Sheet5e {
  const r = sheetSchema.safeParse(json && typeof json === "object" ? json : {});
  return (r.success ? r.data : sheetSchema.parse({})) as Sheet5e;
}

export const blankSheet = (): Sheet5e => readSheet({});

export const findClass = (id: string) => CLASSES.find((c) => c.id === id || c.name.toLowerCase() === id.toLowerCase());
export const findSpecies = (id: string) => SPECIES.find((s) => s.id === id || s.name.toLowerCase() === id.toLowerCase());
export const findBackground = (id: string) => BACKGROUNDS.find((b) => b.id === id || b.name.toLowerCase() === id.toLowerCase());

export type Sourced<T> = T & { source: string };
export type Derived = {
  pb: number;
  mods: Record<Ability, number>;
  saves: Record<Ability, { bonus: number; prof: boolean }>;
  skills: { name: string; ability: Ability; bonus: number; prof: 0 | 1 | 2; source: string }[];
  passive: { perception: number; insight: number; investigation: number };
  ac: number;
  acFrom: string;
  init: number;
  speed: number;
  size: string;
  hpMax: number;
  hp: number;
  hitDie: number;
  darkvision: number;
  spell: { ability: Ability; dc: number; attack: number } | null;
  slots: number[];
  /** Pact Magic slots come back on a short rest. */
  pact: boolean;
  cantrips: number;
  prepared: number;
  features: { group: string; items: Note[] }[];
  autoSpells: Sourced<{ name: string; level: number; note: string; /** Free casts per long rest. */ uses: number }>[];
  profs: string[];
  attacks: (Attack & { bonus: number; damage: string })[];
  cls: SrdClass | undefined;
  classSkills: { n: number; from: string[] };
  /** Where each number came from, for the small source tags. */
  hints: Record<string, string>;
};

const num = (v: string | undefined) => (v && /^[+−-]?\d{1,3}$/.test(v.trim()) ? Number(v.trim().replace("−", "-")) : null);

export function derive(s: Sheet5e): Derived {
  const cls = findClass(s.cls);
  const sp = findSpecies(s.species);
  const sub = sp?.sub.find((x) => x.id === s.sub || x.name === s.sub);
  const bg = findBackground(s.background);
  const level = Math.min(20, Math.max(1, s.level || 1));
  const pb = profBonus(level);
  const mods = Object.fromEntries(ABILITIES.map(({ key }) => [key, mod(s.scores[key] ?? 10)])) as Record<Ability, number>;
  const saves = Object.fromEntries(
    ABILITIES.map(({ key }) => {
      const prof = !!cls?.saves.includes(key);
      return [key, { bonus: num(s.set[`save_${key}`]) ?? mods[key] + (prof ? pb : 0), prof }];
    }),
  ) as Derived["saves"];

  const bgSkills = new Set(bg?.skills ?? []);
  const skills = SKILLS.map(({ name, ability }) => {
    const own = s.skills[name] ?? 0;
    const prof = (Math.max(own, bgSkills.has(name) ? 1 : 0) as 0 | 1 | 2);
    const source = own === 2 ? "Expertise" : bgSkills.has(name) ? bg!.name : own ? (cls?.skillChoose.from.includes(name) ? cls.name : "") : "";
    return { name, ability, bonus: mods[ability] + prof * pb, prof, source };
  });
  const sk = (n: string) => skills.find((x) => x.name === n)!.bonus;

  const sheetLevel = (cls?.levels[level - 1]) ?? null;
  const classFeatures = cls ? cls.levels.slice(0, level).flatMap((l) => l.features) : [];
  const subFeatures = cls?.subclasses.find((x) => x.id === s.subclass || x.name === s.subclass)?.features.filter((f) => f.level <= level) ?? [];
  const has = (name: string) => [...classFeatures, ...subFeatures].some((f) => f.name === name);
  const speciesTraits = [...(sp?.traits ?? []), ...(sub?.traits.filter((t) => t.level <= level) ?? [])];
  const featNames = new Set(s.feats.map((f) => f.name.replace(/\s*\(.*\)$/, "")));
  if (bg) featNames.add(bg.feat.replace(/\s*\(.*\)$/, ""));

  // Armor Class: worn armor, else Unarmored Defense, else 10 + Dex. A shield adds 2.
  const armor = ARMOR.find((a) => a.name === s.armor && a.kind !== "shield");
  let ac: number;
  let acFrom: string;
  if (armor) {
    ac = armor.base + (armor.dex ? (armor.maxDex == null ? mods.dex : Math.min(mods.dex, armor.maxDex)) : 0);
    acFrom = armor.name;
  } else if (cls?.id === "barbarian" && has("Unarmored Defense")) {
    ac = 10 + mods.dex + mods.con;
    acFrom = "Unarmored Defense";
  } else if (cls?.id === "monk" && has("Unarmored Defense") && !s.shield) {
    ac = 10 + mods.dex + mods.wis;
    acFrom = "Unarmored Defense";
  } else {
    ac = 10 + mods.dex;
    acFrom = "No armor";
  }
  if (s.shield) {
    ac += 2;
    acFrom += " + shield";
  }

  const hitDie = cls?.hitDie ?? 8;
  const toughness = speciesTraits.some((t) => /Dwarven Toughness/i.test(t.name)) ? level : 0;
  const hpCalc = Math.max(1, hitDie + mods.con + (level - 1) * (hitDie / 2 + 1 + mods.con) + toughness);
  const hpMax = num(s.set.hp_max) ?? hpCalc;
  const darkvision = Math.max(0, ...speciesTraits.map((t) => Number(/Darkvision \((\d+)/.exec(t.name)?.[1] ?? 0)));
  const spellAbility = cls?.spellAbility ?? null;
  const pact = cls?.id === "warlock";

  const autoSpells = (sub?.traits ?? [])
    .filter((t) => t.spell && t.level <= level)
    .map((t) => {
      // The spell's own level (a Forest Gnome gets the level-1 Speak with Animals at character level 1).
      const lv = SPELLS.find((x) => x.name.toLowerCase() === t.spell!.toLowerCase())?.level ?? (t.level === 1 ? 0 : t.level === 3 ? 1 : 2);
      const uses = /Proficiency Bonus/i.test(t.text) ? pb : 1;
      return { name: t.spell!, level: lv, uses, note: lv > 0 ? (uses > 1 ? `${uses} times per long rest without a slot` : "once per long rest without a slot") : "", source: sp!.name };
    });
  if (speciesTraits.some((t) => t.name === "Otherworldly Presence")) autoSpells.push({ name: "Thaumaturgy", level: 0, uses: 1, note: "", source: sp!.name });

  const atk = (a: Attack) => {
    const key: Ability = a.ability === "spell" ? (spellAbility ?? "int") : a.ability;
    const m = mods[key];
    const isSpell = a.ability === "spell";
    const damage = a.dice ? `${a.dice}${!isSpell && m ? signed(m).replace("+", " + ").replace("-", " − ") : ""}${a.type ? ` ${a.type}` : ""}` : a.type;
    return { ...a, bonus: m + (a.prof ? pb : 0), damage: damage.trim() };
  };

  const hints: Record<string, string> = {
    pb: `Level ${level}`,
    hp: cls ? `d${hitDie} ${cls.name}${toughness ? " + Dwarven Toughness" : ""}` : "",
    speed: sp ? sp.name : "",
    init: featNames.has("Alert") ? "Dex + Alert" : "Dex",
  };

  // Hand-written features (card #532 "Other doesn't work"): a name-only line like "Darkvision, Fey
  // Ancestry" is split into one item each, and names the sheet already lists are dropped.
  const bare = (n: string) => n.toLowerCase().replace(/\s*\(.*\)\s*$/, "").trim();
  const known = new Set([...classFeatures, ...subFeatures, ...speciesTraits, ...s.feats].map((f) => bare(f.name)));
  if (bg) known.add(bare(bg.feat));
  const other = s.extraFeatures
    .flatMap((f) => (!f.text && f.name.includes(",") ? f.name.split(",").map((n) => ({ name: n.trim(), text: "" })) : [f]))
    .filter((f) => f.name && !known.has(bare(f.name)));

  return {
    pb,
    mods,
    saves,
    skills,
    passive: {
      perception: num(s.set.passive) ?? 10 + sk("Perception"),
      insight: 10 + sk("Insight"),
      investigation: 10 + sk("Investigation"),
    },
    ac: num(s.set.ac) ?? ac,
    acFrom: num(s.set.ac) != null ? "Set by hand" : acFrom,
    init: num(s.set.init) ?? mods.dex + (featNames.has("Alert") ? pb : 0),
    // Monk Unarmored Movement: faster with no armor and no shield.
    speed: num(s.set.speed) ?? (sp?.speed ?? 30) + (cls?.id === "monk" && !armor && !s.shield ? Number(cls.levels[level - 1]?.extra.unarmored_movement_bonus ?? 0) || 0 : 0),
    size: s.size || sp?.sizes[0] || "Medium",
    hpMax,
    hp: s.hp == null ? hpMax : Math.min(s.hp, hpMax),
    hitDie,
    darkvision,
    spell: spellAbility ? { ability: spellAbility, dc: 8 + pb + mods[spellAbility], attack: pb + mods[spellAbility] } : null,
    slots: sheetLevel?.slots.length ? sheetLevel.slots : [],
    pact,
    cantrips: sheetLevel?.cantrips ?? 0,
    prepared: sheetLevel?.prepared ?? 0,
    features: [
      cls && { group: cls.name, items: [...classFeatures.filter((f) => !/ Subclass$/.test(f.name) || !subFeatures.length), ...subFeatures].map(({ name, text }) => ({ name, text })) },
      sp && { group: sp.name, items: speciesTraits.map(({ name, text }) => ({ name, text })) },
      bg && { group: `${bg.name} (background)`, items: [{ name: bg.feat, text: "Origin feat from your background." }] },
      s.feats.length && { group: "Feats", items: s.feats },
      other.length && { group: "Other", items: other },
    ].filter(Boolean) as Derived["features"],
    autoSpells,
    profs: [...(cls?.profs ?? []), ...(bg?.tools ?? [])],
    attacks: s.attacks.map(atk),
    cls,
    classSkills: cls?.skillChoose ?? { n: 0, from: [] },
    hints,
  };
}

/**
 * The flat keys every other screen already reads (party strip, initiative, My turn, wiki): class,
 * level, species, ac, hp_max, speed, init, passive, saves and slots. Written on every save.
 */
export function legacyStats(s: Sheet5e, d: Derived): Record<string, unknown> {
  const out: Record<string, unknown> = {
    class: d.cls?.name ?? s.cls,
    level: String(s.level),
    species: findSpecies(s.species)?.name ?? s.species,
    ac: String(d.ac),
    hp_max: String(d.hpMax),
    speed: String(d.speed),
    // No "+": the database copies only plain numbers to the PC (party strip, initiative).
    init: String(d.init),
    passive: String(d.passive.perception),
    passive_insight: String(d.passive.insight),
    passive_investigation: String(d.passive.investigation),
    saves: formatSaves(Object.fromEntries(ABILITIES.map(({ key }) => [key, signed(d.saves[key].bonus)]))),
  };
  const slots = Object.fromEntries(d.slots.flatMap((n, i) => (n ? [[String(i + 1), String(n)]] : [])));
  if (Object.keys(slots).length) out.slots = slots;
  for (const k of Object.keys(out)) if (out[k] === "" || out[k] == null) delete out[k];
  return out;
}
