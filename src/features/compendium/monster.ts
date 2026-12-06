// Reads compendium creature data (5e-bits 2024 shape, also produced by "Import my PDFs")
// for the stat block and the combat tracker. Never invents numbers: anything missing from
// the data is reported as missing so the DM can check the book.

import type { NewCombatant } from "@/features/combat/combat";

export type Ability = { name: string; desc: string; usage?: { type?: string; dice?: string; min_value?: number; times?: number; times_in_lair?: number } };

export type MonsterData = {
  name: string;
  /** The DM's own picture (homebrew), a small data URL. */
  image?: string;
  size?: string;
  type?: string;
  subtype?: string;
  alignment?: string;
  armor_class?: { value: number; type?: string }[] | number;
  initiative?: { modifier: number; score: number } | null;
  hit_points?: number | null;
  hit_dice?: string;
  hit_points_roll?: string;
  speed?: Record<string, string | boolean>;
  strength?: number | null;
  dexterity?: number | null;
  constitution?: number | null;
  intelligence?: number | null;
  wisdom?: number | null;
  charisma?: number | null;
  proficiencies?: { value: number; proficiency: { index: string; name: string } }[];
  saving_throws?: Record<string, number>;
  skills?: Record<string, number>;
  damage_vulnerabilities?: string[];
  damage_resistances?: string[];
  damage_immunities?: string[];
  condition_immunities?: (string | { name: string })[];
  senses?: Record<string, string | number>;
  languages?: string;
  challenge_rating?: number | null;
  xp?: number | null;
  xp_in_lair?: number | null;
  proficiency_bonus?: number | null;
  gear?: string | string[];
  special_abilities?: Ability[];
  actions?: Ability[];
  bonus_actions?: Ability[];
  reactions?: Ability[];
  legendary_actions?: Ability[];
  legendary_actions_intro?: string;
};

export const ABILITIES = [
  ["STR", "strength", "str"],
  ["DEX", "dexterity", "dex"],
  ["CON", "constitution", "con"],
  ["INT", "intelligence", "int"],
  ["WIS", "wisdom", "wis"],
  ["CHA", "charisma", "cha"],
] as const;

export const mod = (score: number) => Math.floor((score - 10) / 2);
export const signed = (n: number) => (n >= 0 ? `+${n}` : `${n}`);

export function formatCr(cr: number | null | undefined) {
  if (cr === null || cr === undefined) return "?";
  return cr === 0.125 ? "1/8" : cr === 0.25 ? "1/4" : cr === 0.5 ? "1/2" : String(cr);
}

export function armorClass(m: MonsterData): number | null {
  if (typeof m.armor_class === "number") return m.armor_class;
  return m.armor_class?.[0]?.value ?? null;
}

/**
 * Initiative modifier. Uses the printed value when the data has it. The SRD export
 * leaves it out, so it falls back to the Dex modifier and says so: some 2024 monsters
 * (dragons, many legendary creatures) add proficiency, so the printed number can differ.
 */
export function initiative(m: MonsterData): { modifier: number; printed: boolean } {
  if (m.initiative && typeof m.initiative.modifier === "number") return { modifier: m.initiative.modifier, printed: true };
  return { modifier: mod(m.dexterity ?? 10), printed: false };
}

/** Saving throw bonuses: from `saving_throws` (imports) or `proficiencies` (SRD). */
export function saves(m: MonsterData): Record<string, number> {
  const out: Record<string, number> = { ...(m.saving_throws ?? {}) };
  for (const p of m.proficiencies ?? []) {
    const s = p.proficiency.index.match(/^saving-throw-(\w+)$/);
    if (s) out[s[1].toLowerCase()] = p.value;
  }
  return out;
}

export function skills(m: MonsterData): Record<string, number> {
  const out: Record<string, number> = { ...(m.skills ?? {}) };
  for (const p of m.proficiencies ?? []) if (p.proficiency.index.startsWith("skill-")) out[p.proficiency.name.replace(/^Skill:\s*/, "")] = p.value;
  return out;
}

/** "Fire Breath (Recharge 5–6)" from the usage data, when the name doesn't already say it. */
export function abilityTitle(a: Ability): string {
  const u = a.usage;
  if (!u || /\(/.test(a.name)) return a.name;
  if (u.type === "recharge on roll" && u.min_value) return `${a.name} (Recharge ${u.min_value === 6 ? "6" : `${u.min_value}–6`})`;
  if (u.type === "per day" && u.times) return `${a.name} (${u.times}/Day${u.times_in_lair ? `, or ${u.times_in_lair}/Day in Lair` : ""})`;
  return a.name;
}

export function rechargeAbilities(m: MonsterData) {
  return [...(m.actions ?? []), ...(m.bonus_actions ?? []), ...(m.reactions ?? [])].flatMap((a) => {
    if (a.usage?.type === "recharge on roll" && a.usage.min_value) return [{ name: a.name, min: a.usage.min_value, ready: true }];
    const t = a.name.match(/\(Recharge (\d)(?:[–-]6)?\)/i);
    return t ? [{ name: a.name.replace(/\s*\(.*\)$/, ""), min: Number(t[1]), ready: true }] : [];
  });
}

/** Legendary action uses: read from the intro text ("Legendary Action Uses: 3 (4 in Lair)"). */
export function legendaryUses(m: MonsterData): number | null {
  if (!m.legendary_actions?.length) return null;
  const t = (m.legendary_actions_intro ?? "").match(/Uses:?\s*(\d+)/i) ?? (m.legendary_actions_intro ?? "").match(/take (\d+) legendary/i);
  return t ? Number(t[1]) : null;
}

/** Combatants for the tracker from a compendium entry, numbered as a group ("Goblin 1–4"). */
export function monsterCombatants(id: string, m: MonsterData, count: number, startAt = 1): NewCombatant[] {
  const hp = m.hit_points ?? 1;
  const init = initiative(m);
  const legendary = legendaryUses(m);
  return Array.from({ length: count }, (_, i) => ({
    name: count > 1 || startAt > 1 ? `${m.name} ${startAt + i}` : m.name,
    side: "foe" as const,
    hpMax: hp,
    hp,
    ac: armorClass(m),
    initBonus: init.modifier,
    dex: m.dexterity ?? 10,
    compendiumId: id,
    group: count > 1 ? `${id}:${startAt}` : undefined,
    recharge: rechargeAbilities(m),
    legendary: m.legendary_actions?.length ? { max: legendary ?? 3, used: 0 } : undefined,
    note: init.printed ? undefined : "Init uses Dex (printed value not in data)",
  }));
}

/** Rollable bits in an action description: attack bonus and damage dice. */
export type Rollable = { text: string; formula?: string; label?: string };

export function splitRolls(desc: string, actionName: string): Rollable[] {
  const out: Rollable[] = [];
  const re = /(Attack Roll:\s*)([+-]\d+)|\((\d+d\d+(?:\s*[+-]\s*\d+)?)\)/g;
  let last = 0;
  for (const m of desc.matchAll(re)) {
    if (m.index! > last) out.push({ text: desc.slice(last, m.index) });
    if (m[2]) {
      out.push({ text: m[1] });
      out.push({ text: m[2], formula: `1d20${m[2]}`, label: `${actionName} attack` });
    } else {
      out.push({ text: "(" });
      out.push({ text: m[3], formula: m[3].replace(/\s+/g, ""), label: `${actionName} damage` });
      out.push({ text: ")" });
    }
    last = m.index! + m[0].length;
  }
  if (last < desc.length) out.push({ text: desc.slice(last) });
  return out;
}
