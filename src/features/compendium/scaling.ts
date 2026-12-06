// Monster scaling and quick monsters (F-12.04). Pure, so it is unit-tested.
// Targets are rule-of-thumb formulas tuned to sit near common 5e benchmarks; they are not a copied table.

import { formatCr, type Ability, type MonsterData } from "./monster";

export const CRS = [0, 0.125, 0.25, 0.5, ...Array.from({ length: 30 }, (_, i) => i + 1)];

const XP: Record<string, number> = {
  "0": 10, "0.125": 25, "0.25": 50, "0.5": 100, "1": 200, "2": 450, "3": 700, "4": 1100, "5": 1800, "6": 2300, "7": 2900, "8": 3900,
  "9": 5000, "10": 5900, "11": 7200, "12": 8400, "13": 10000, "14": 11500, "15": 13000, "16": 15000, "17": 18000, "18": 20000,
  "19": 22000, "20": 25000, "21": 33000, "22": 41000, "23": 50000, "24": 62000, "25": 75000, "26": 90000, "27": 105000,
  "28": 120000, "29": 135000, "30": 155000,
};

export type CrRow = { cr: number; label: string; prof: number; ac: number; hp: number; attack: number; damage: number; dc: number; xp: number };

const FRACTION: Record<number, { hp: number; damage: number }> = { 0: { hp: 4, damage: 1 }, 0.125: { hp: 10, damage: 3 }, 0.25: { hp: 25, damage: 5 }, 0.5: { hp: 43, damage: 8 } };

/** Target numbers for one CR: proficiency, AC, average HP, attack bonus, damage per round, save DC, XP. */
export function crRow(cr: number): CrRow {
  const prof = cr < 1 ? 2 : 2 + Math.floor((cr - 1) / 4);
  const low = FRACTION[cr];
  return {
    cr,
    label: formatCr(cr),
    prof,
    ac: cr < 4 ? 13 : Math.min(19, 13 + Math.floor((cr - 1) / 3)),
    hp: low ? low.hp : Math.round(15 * cr + 63),
    attack: cr < 3 ? 3 : Math.min(14, 3 + Math.floor(cr / 2.5)),
    damage: low ? low.damage : Math.round(6 * cr + 6),
    dc: cr < 3 ? 13 : Math.min(23, 11 + prof),
    xp: XP[String(cr)] ?? 0,
  };
}

export const CR_TABLE: CrRow[] = CRS.map(crRow);

const DICE_RE = /(\d+) \((\d+)d(\d+)(?: ?([+-]) ?(\d+))?\)/g;
const HIT_RE = /([+-]\d+) to hit/g;
const ROLL_RE = /(Attack Roll: )([+-]\d+)/g;
const DC_RE = /DC (\d+)/g;

/** Re-rolls "13 (2d8 + 4)" so its average becomes about `ratio` times larger, keeping the die and modifier. */
export function scaleDamage(text: string, ratio: number): string {
  return text.replace(DICE_RE, (_all, _avg, n, die, sign, bonus) => {
    const add = bonus ? (sign === "-" ? -1 : 1) * Number(bonus) : 0;
    const avgDie = (Number(die) + 1) / 2;
    const target = (Number(n) * avgDie + add) * ratio;
    const count = Math.max(1, Math.round((target - add) / avgDie));
    // One die can't go lower, so a big modifier shrinks instead when scaling down.
    const mod = count * avgDie + add > target + avgDie / 2 ? Math.max(0, Math.round(target - count * avgDie)) : add;
    const avg = Math.max(1, Math.floor(count * avgDie + mod));
    return `${avg} (${count}d${die}${mod ? ` ${mod < 0 ? "-" : "+"} ${Math.abs(mod)}` : ""})`;
  });
}

const sign = (n: number) => `${n >= 0 ? "+" : ""}${n}`;
const shiftText = (text: string, hit: number, dc: number, ratio: number) =>
  scaleDamage(
    text
      .replace(HIT_RE, (_a, n) => `${sign(Number(n) + hit)} to hit`)
      .replace(ROLL_RE, (_a, pre, n) => `${pre}${sign(Number(n) + hit)}`)
      .replace(DC_RE, (_a, n) => `DC ${Number(n) + dc}`),
    ratio,
  );

/** "1d6+2" → same die and modifier, count scaled by ratio. */
export function scaleDice(formula: string, ratio: number): string {
  const m = /^(\d+)d(\d+)\s*(?:([+-])\s*(\d+))?$/.exec(formula.trim());
  if (!m) return formula;
  const out = scaleDamage(`0 (${m[1]}d${m[2]}${m[3] ? ` ${m[3]} ${m[4]}` : ""})`, ratio);
  return /\((.*)\)/.exec(out)![1].replace(/ /g, "");
}

type RichAbility = Ability & { attack_bonus?: number; dc?: { dc_value?: number }; damage?: { damage_dice?: string }[] };

export type ScaleDiff = { label: string; from: string; to: string };

/** A copy of a monster moved from its CR to `target`: HP, AC, to-hit, DCs and damage shift by the table's deltas. */
export function scaleMonster(m: MonsterData, target: number): { monster: MonsterData; diff: ScaleDiff[] } {
  const fromCr = m.challenge_rating ?? 1;
  const a = crRow(fromCr);
  const b = crRow(target);
  const hp = m.hit_points ?? a.hp;
  const ac = typeof m.armor_class === "number" ? m.armor_class : (m.armor_class?.[0]?.value ?? a.ac);
  const hpTo = Math.max(1, Math.round((hp * b.hp) / a.hp));
  const acTo = Math.max(5, ac + (b.ac - a.ac));
  const hit = b.attack - a.attack;
  const dc = b.dc - a.dc;
  const ratio = b.damage / a.damage;
  const shift = (list?: Ability[]) =>
    list?.map((x) => {
      const r = x as RichAbility;
      return {
        ...r,
        desc: shiftText(r.desc, hit, dc, ratio),
        ...(typeof r.attack_bonus === "number" ? { attack_bonus: r.attack_bonus + hit } : {}),
        ...(r.dc?.dc_value ? { dc: { ...r.dc, dc_value: r.dc.dc_value + dc } } : {}),
        ...(r.damage ? { damage: r.damage.map((d) => (d.damage_dice ? { ...d, damage_dice: scaleDice(d.damage_dice, ratio) } : d)) } : {}),
      };
    });
  const monster: MonsterData = {
    ...m,
    name: m.name,
    challenge_rating: target,
    xp: b.xp,
    proficiency_bonus: b.prof,
    hit_points: hpTo,
    hit_dice: undefined,
    hit_points_roll: undefined,
    armor_class: Array.isArray(m.armor_class) ? m.armor_class.map((x, i) => (i === 0 ? { ...x, value: acTo } : x)) : acTo,
    special_abilities: shift(m.special_abilities),
    actions: shift(m.actions),
    bonus_actions: shift(m.bonus_actions),
    reactions: shift(m.reactions),
    legendary_actions: shift(m.legendary_actions),
  };
  const sample = (m.actions ?? []).find((x) => /\d+ \(\d+d\d+/.test(x.desc));
  const diff: ScaleDiff[] = [
    { label: "CR", from: formatCr(fromCr), to: formatCr(target) },
    { label: "Hit points", from: String(hp), to: String(hpTo) },
    { label: "Armor class", from: String(ac), to: String(acTo) },
    { label: "To hit", from: "", to: `${hit >= 0 ? "+" : ""}${hit}` },
    { label: "Save DCs", from: "", to: `${dc >= 0 ? "+" : ""}${dc}` },
    { label: "Damage", from: "", to: `×${ratio.toFixed(2)}` },
    ...(sample ? [{ label: sample.name, from: sample.desc, to: shiftText(sample.desc, hit, dc, ratio) }] : []),
  ];
  return { monster, diff };
}

export const ROLES = {
  brute: { label: "Brute", hp: 1.25, ac: -1, damage: 1.15, dc: 0, ranged: false, hint: "Hits hard, soaks damage" },
  skirmisher: { label: "Skirmisher", hp: 0.9, ac: 1, damage: 1, dc: 0, ranged: false, hint: "Fast, slippery, hard to pin" },
  artillery: { label: "Artillery", hp: 0.75, ac: -1, damage: 1.2, dc: 0, ranged: true, hint: "Deals damage from range" },
  controller: { label: "Controller", hp: 0.9, ac: 0, damage: 0.8, dc: 1, ranged: true, hint: "Saves and conditions" },
} as const;
export type Role = keyof typeof ROLES;

const dice = (avg: number, die: number) => {
  const count = Math.max(1, Math.round(avg / ((die + 1) / 2)));
  return `${Math.max(1, Math.floor((count * (die + 1)) / 2))} (${count}d${die})`;
};

/** A balanced stat block from a name, CR, role and one signature move (T-12.04.03). */
export function quickMonster(input: { name: string; cr: number; role: Role; signature: string; type?: string; size?: string }): MonsterData {
  const r = crRow(input.cr);
  const role = ROLES[input.role];
  const hp = Math.max(1, Math.round(r.hp * role.hp));
  const perRound = r.damage * role.damage;
  const attacks = input.cr >= 5 ? 2 : 1;
  const main = Math.max(1, (perRound * 0.6) / attacks);
  const sig = Math.max(1, perRound * 0.9);
  const prime = Math.min(30, 12 + Math.round(r.attack - r.prof) * 2);
  const reach = role.ranged ? "Ranged Attack Roll: " : "Melee Attack Roll: ";
  const range = role.ranged ? "range 60/240 ft." : "reach 5 ft.";
  const signature = input.signature.trim() || "Signature move";
  return {
    name: input.name.trim() || "Quick monster",
    size: input.size || "Medium",
    type: input.type || "monstrosity",
    alignment: "unaligned",
    armor_class: r.ac + role.ac,
    hit_points: hp,
    speed: { walk: input.role === "skirmisher" ? "40 ft." : "30 ft." },
    strength: role.ranged ? 10 : prime,
    dexterity: role.ranged || input.role === "skirmisher" ? prime : 12,
    constitution: 12 + Math.min(10, Math.floor(input.cr / 2)) * 2,
    intelligence: input.role === "controller" ? prime : 8,
    wisdom: 12,
    charisma: 10,
    challenge_rating: input.cr,
    xp: r.xp,
    proficiency_bonus: r.prof,
    special_abilities:
      input.role === "skirmisher" ? [{ name: "Slippery", desc: "Opportunity attacks against it have disadvantage." }] : [],
    actions: [
      ...(attacks > 1 ? [{ name: "Multiattack", desc: `It makes ${attacks} attacks.` }] : []),
      { name: role.ranged ? "Bolt" : "Strike", desc: `${reach}+${r.attack}, ${range} Hit: ${dice(main, role.ranged ? 8 : 10)} ${role.ranged ? "piercing" : "bludgeoning"} damage.` },
      {
        name: `${signature} (Recharge 5–6)`,
        desc:
          input.role === "controller"
            ? `Each creature in a 20-foot radius makes a DC ${r.dc + role.dc} Strength saving throw. Failure: ${dice(sig * 0.6, 6)} bludgeoning damage and it is restrained until the end of its next turn. Success: half damage only.`
            : `One creature it can see within 30 feet makes a DC ${r.dc + role.dc} Dexterity saving throw. Failure: ${dice(sig, 8)} force damage. Success: half damage.`,
      },
    ],
  };
}
