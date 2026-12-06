// D&D 5e (2024) pack: wraps the existing compendium reader and the import parser,
// and adds 2024-style encounter math (XP budget per character).

import { CONDITIONS } from "@/features/combat/combat";
import { armorClass, formatCr, initiative, monsterCombatants, type MonsterData } from "@/features/compendium/monster";
import { parseStatBlock, XP_BY_CR } from "@/features/library/parse-statblock";
import { roll } from "@/lib/dice";
import { parseAttackLine, type PackStatBlock, type SystemPack } from "./pack";

/** XP budget per character by level: [low, moderate, high] (2024 DMG, "Combat Encounter Difficulty"). */
export const XP_BUDGET: Record<number, [number, number, number]> = {
  1: [50, 75, 100], 2: [100, 150, 200], 3: [150, 225, 400], 4: [250, 375, 500], 5: [500, 750, 1100],
  6: [600, 1000, 1400], 7: [750, 1300, 1700], 8: [1000, 1700, 2100], 9: [1300, 2000, 2600], 10: [1600, 2300, 3100],
  11: [1900, 2900, 4100], 12: [2200, 3700, 4700], 13: [2600, 4200, 5400], 14: [2900, 4900, 6200], 15: [3300, 5400, 7800],
  16: [3800, 6100, 9800], 17: [4500, 7200, 11700], 18: [5000, 8700, 14200], 19: [5500, 10700, 17200], 20: [6400, 13200, 22000],
};

const xpFor = (sb: PackStatBlock) => {
  const fromExtra = sb.extra.find(([k]) => k === "XP")?.[1];
  const n = fromExtra ? Number(fromExtra.replace(/,/g, "")) : NaN;
  if (Number.isFinite(n)) return n;
  return sb.rank === null ? 0 : (XP_BY_CR[String(sb.rank)] ?? 0);
};

export function fromMonster(m: MonsterData): PackStatBlock {
  const attacks = (m.actions ?? []).flatMap((a) => {
    const hit = a.desc.match(/(?:Attack Roll|to hit)[:\s]*([+-]\d+)/i);
    const dmg = a.desc.match(/\((\d+d\d+(?:\s*[+-]\s*\d+)?)\)/);
    if (!hit && !dmg) return [];
    return [{ name: a.name, bonus: hit ? Number(hit[1]) : null, damage: dmg ? dmg[1].replace(/\s/g, "") : null, text: a.desc }];
  });
  const ac = armorClass(m);
  const missing: string[] = [];
  if (m.hit_points == null) missing.push("HP");
  if (ac === null) missing.push("AC");
  if (m.challenge_rating == null) missing.push("CR");
  return {
    name: m.name,
    rank: m.challenge_rating ?? null,
    rankLabel: "CR",
    hp: m.hit_points ?? null,
    defense: ac,
    initBonus: initiative(m).modifier,
    speed: Object.entries(m.speed ?? {})
      .filter(([, v]) => typeof v === "string")
      .map(([k, v]) => (k === "walk" ? String(v) : `${k} ${v}`))
      .join(", "),
    attacks,
    traits: (m.special_abilities ?? []).map((a) => ({ name: a.name, text: a.desc })),
    extra: [
      ["CR", formatCr(m.challenge_rating)],
      ["XP", m.xp != null ? String(m.xp) : ""],
      ["Type", [m.size, m.type].filter(Boolean).join(" ")],
    ].filter(([, v]) => v) as [string, string][],
    missing,
  };
}

export const dnd5e: SystemPack = {
  id: "dnd5e",
  name: "D&D 5e (2024)",
  blurb: "SRD 5.2 stat blocks, d20 checks with advantage, XP-budget encounter math.",
  defenseLabel: "AC",
  rankLabel: "CR",
  conditions: CONDITIONS,
  check(bonus, rng, opts = {}) {
    const mode = opts.mode ?? "normal";
    const formula = mode === "advantage" ? "2d20kh1" : mode === "disadvantage" ? "2d20kl1" : "1d20";
    const natural = roll(formula, rng).total;
    const total = natural + bonus;
    let outcome: "success" | "failure" | "crit" | "fumble" | undefined;
    if (natural === 20) outcome = "crit";
    else if (natural === 1) outcome = "fumble";
    else if (opts.target !== undefined) outcome = total >= opts.target ? "success" : "failure";
    const sign = bonus >= 0 ? `+ ${bonus}` : `- ${-bonus}`;
    return { total, natural, outcome, text: `${natural} ${sign} = ${total}${opts.target !== undefined ? ` vs AC ${opts.target}` : ""}` };
  },
  parseText(text) {
    const { monster } = parseStatBlock(text);
    const sb = fromMonster(monster as unknown as MonsterData);
    if (!sb.attacks.length) {
      for (const line of text.split("\n")) {
        const a = /[+-]\d/.test(line) ? parseAttackLine(line) : null;
        if (a) sb.attacks.push(a);
      }
    }
    return sb;
  },
  fromData: (data) => fromMonster(data as MonsterData),
  encounter(partyLevels, foes) {
    const levels = partyLevels.filter((l) => l >= 1).map((l) => Math.min(20, Math.round(l)));
    const sums = [0, 0, 0];
    for (const l of levels) XP_BUDGET[l].forEach((v, i) => (sums[i] += v));
    const spent = foes.reduce((a, f) => a + xpFor(f), 0);
    const names = ["Low", "Moderate", "High"];
    // Up to the Low budget = Low, up to Moderate = Moderate, up to High = High.
    const difficulty = !levels.length ? "No party" : spent <= sums[0] ? "Low" : spent <= sums[1] ? "Moderate" : spent <= sums[2] ? "High" : "Beyond High";
    return {
      difficulty,
      scale: sums[2] ? Math.min(1, spent / (sums[2] * 1.25)) : 1,
      spent,
      budgets: names.map((n, i) => [n, sums[i]] as [string, number]),
      note: "2024 rules: add the foes' XP and compare with the party's budget.",
    };
  },
  toCombatants(sb, count, idPrefix = sb.name.toLowerCase()) {
    return monsterCombatants(idPrefix, {
      name: sb.name,
      hit_points: sb.hp,
      armor_class: sb.defense ?? undefined,
      initiative: { modifier: sb.initBonus, score: 10 + sb.initBonus },
    }, count);
  },
};
