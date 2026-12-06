// AI monster drafts (F-12.08). Pure, so it is unit-tested.
// The model writes only words: name, look, traits and what moves do. Code puts in every
// number from the stats-by-CR targets, so the result is balanced for its CR.

import { z } from "zod";
import { readSenses, readSpeed } from "@/features/compendium/homebrew";
import type { Ability, MonsterData } from "@/features/compendium/monster";
import { crRow, quickMonster, ROLES, type Role } from "@/features/compendium/scaling";

const SIZES = ["Tiny", "Small", "Medium", "Large", "Huge", "Gargantuan"] as const;
const ABIL = ["Strength", "Dexterity", "Constitution", "Intelligence", "Wisdom", "Charisma"] as const;
const words = z.object({ name: z.string(), desc: z.string().describe("No numbers for damage, bonuses or DCs. Use {dc} for the save DC and {hit} for the attack bonus if needed.") });

export const draftSchema = z.object({
  name: z.string(),
  size: z.enum(SIZES),
  type: z.string().describe("Creature type, e.g. fey, undead, monstrosity."),
  alignment: z.string(),
  role: z.enum(["brute", "skirmisher", "artillery", "controller"]),
  look: z.string().describe("Two sentences a DM can read aloud."),
  speed: z.string().describe('Like "30 ft., swim 30 ft."'),
  senses: z.string().describe('Like "darkvision 60 ft."'),
  languages: z.string(),
  damage_resistances: z.array(z.string()),
  damage_immunities: z.array(z.string()),
  condition_immunities: z.array(z.string()),
  traits: z.array(words).describe("One to three passive traits."),
  attack: z.object({ name: z.string(), ranged: z.boolean(), damage_type: z.string(), rider: z.string().describe("Extra effect on a hit, or empty.") }),
  signature: z.object({
    name: z.string(),
    save: z.enum(ABIL),
    area: z.string().describe('Who it affects, e.g. "each creature in a 15-foot cone" or "one creature it can see within 30 feet".'),
    damage_type: z.string(),
    effect: z.string().describe("What else happens on a failed save, or empty."),
  }),
  bonus_actions: z.array(words),
  reactions: z.array(words),
  lair_actions: z.array(words).describe("Empty unless the DM asked for a lair."),
});
export type Draft = z.infer<typeof draftSchema>;

const avgDice = (avg: number, bigDie: number) => {
  // Small hits use d6 so rounding to whole dice doesn't lose a third of the damage.
  const die = avg < 10 ? 6 : bigDie;
  const count = Math.max(1, Math.round(avg / ((die + 1) / 2)));
  return `${Math.max(1, Math.floor((count * (die + 1)) / 2))} (${count}d${die})`;
};

/** Strip any dice or numeric DC the model slipped in, then fill {dc} and {hit}. */
export function fillNumbers(text: string, dc: number, hit: number): string {
  return text
    .replace(/\b\d+\s*\(\d+d\d+(?:\s*[+-]\s*\d+)?\)/g, "some")
    .replace(/\bDC\s*\d+/gi, `DC ${dc}`)
    .replace(/\{dc\}/gi, String(dc))
    .replace(/\{hit\}/gi, `+${hit}`);
}

/** A balanced stat block for `cr` from the model's words. */
export function buildMonster(d: Draft, cr: number): MonsterData {
  const role = (Object.keys(ROLES) as Role[]).includes(d.role as Role) ? (d.role as Role) : "brute";
  const r = crRow(cr);
  const dc = r.dc + ROLES[role].dc;
  const base = quickMonster({ name: d.name, cr, role, signature: d.signature.name, type: d.type, size: d.size });
  const perRound = r.damage * ROLES[role].damage;
  const attacks = cr >= 5 ? 2 : 1;
  const main = Math.max(1, (perRound * 0.6) / attacks);
  const sig = Math.max(1, perRound * 0.9);
  const reach = d.attack.ranged ? "Ranged Attack Roll:" : "Melee Attack Roll:";
  const range = d.attack.ranged ? "range 60/240 ft." : "reach 5 ft.";
  const fix = (a: { name: string; desc: string }): Ability => ({ name: a.name.trim(), desc: fillNumbers(a.desc.trim(), dc, r.attack) });
  const rider = d.attack.rider.trim() ? ` ${fillNumbers(d.attack.rider.trim(), dc, r.attack)}` : "";
  const effect = d.signature.effect.trim() ? ` ${fillNumbers(d.signature.effect.trim(), dc, r.attack)}` : "";
  const legendary = d.lair_actions.map(fix);
  return {
    ...base,
    alignment: d.alignment || "unaligned",
    speed: Object.keys(readSpeed(d.speed)).length ? readSpeed(d.speed) : base.speed,
    senses: { ...readSenses(d.senses), passive_perception: 10 + Math.floor(((base.wisdom ?? 10) - 10) / 2) },
    languages: d.languages || "—",
    damage_resistances: d.damage_resistances,
    damage_immunities: d.damage_immunities,
    condition_immunities: d.condition_immunities,
    special_abilities: [...d.traits.map(fix), ...(base.special_abilities ?? [])],
    actions: [
      ...(attacks > 1 ? [{ name: "Multiattack", desc: `It makes ${attacks} ${d.attack.name} attacks.` }] : []),
      { name: d.attack.name, desc: `${reach} +${r.attack}, ${range} Hit: ${avgDice(main, d.attack.ranged ? 8 : 10)} ${d.attack.damage_type} damage.${rider}` },
      {
        name: `${d.signature.name} (Recharge 5–6)`,
        desc: `${d.signature.area[0]?.toUpperCase() ?? ""}${d.signature.area.slice(1)} makes a DC ${dc} ${d.signature.save} saving throw. Failure: ${avgDice(sig, 8)} ${d.signature.damage_type} damage.${effect} Success: half damage.`,
      },
    ],
    bonus_actions: d.bonus_actions.map(fix),
    reactions: d.reactions.map(fix),
    ...(legendary.length ? { legendary_actions: legendary, legendary_actions_intro: "On initiative count 20 (losing initiative ties), it can take one lair action." } : {}),
  };
}

export type Check = { label: string; value: string; target: string; ok: boolean };

const avgOf = (text: string) => [...text.matchAll(/\b(\d+)\s*\(\d+d\d+/g)].map((m) => Number(m[1]));

/** Checks a stat block against the CR targets before it is shown (T-12.08.03). */
export function validateMonster(m: MonsterData, cr: number): Check[] {
  const r = crRow(cr);
  const ac = typeof m.armor_class === "number" ? m.armor_class : (m.armor_class?.[0]?.value ?? 0);
  const hp = m.hit_points ?? 0;
  const acts = m.actions ?? [];
  const hits = acts.flatMap((a) => [...a.desc.matchAll(/Attack Roll:\s*\+(\d+)/g)].map((x) => Number(x[1])));
  const dcs = [...acts, ...(m.special_abilities ?? []), ...(m.bonus_actions ?? []), ...(m.reactions ?? [])].flatMap((a) => [...a.desc.matchAll(/DC (\d+)/g)].map((x) => Number(x[1])));
  const multi = Number(acts.find((a) => a.name === "Multiattack")?.desc.match(/makes (\d+)/)?.[1] ?? 1);
  const attack = acts.find((a) => /Attack Roll/.test(a.desc));
  const atk = attack ? (avgOf(attack.desc)[0] ?? 0) * multi : 0;
  const sig = acts.find((a) => /Recharge/.test(a.name));
  const sigAvg = sig ? (avgOf(sig.desc)[0] ?? 0) : 0;
  // Over three rounds: the recharge move once, regular attacks twice.
  const perRound = Math.round(sigAvg && atk ? (sigAvg + 2 * atk) / 3 : atk || sigAvg);
  const within = (v: number, t: number, pct: number) => Math.abs(v - t) <= Math.max(1, t * pct);
  return [
    { label: "Armor Class", value: String(ac), target: String(r.ac), ok: Math.abs(ac - r.ac) <= 2 },
    { label: "Hit points", value: String(hp), target: String(r.hp), ok: within(hp, r.hp, 0.35) },
    { label: "Attack bonus", value: hits.length ? `+${Math.max(...hits)}` : "—", target: `+${r.attack}`, ok: hits.every((h) => Math.abs(h - r.attack) <= 2) },
    { label: "Save DC", value: dcs.length ? String(Math.max(...dcs)) : "—", target: String(r.dc), ok: dcs.every((d) => Math.abs(d - r.dc) <= 2) },
    { label: "Damage per round", value: String(perRound), target: String(r.damage), ok: within(perRound, r.damage, 0.5) },
  ];
}
