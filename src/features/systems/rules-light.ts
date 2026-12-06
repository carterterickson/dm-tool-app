// Generic rules-light pack (T-12.06.02): HP, defense and attacks only.
// Checks are d20 + bonus against a target. Encounter math compares total foe levels to the party.

import { roll } from "@/lib/dice";
import { genericCombatants, parseAttackLine, type PackStatBlock, type SystemPack } from "./pack";

const num = (s: string | undefined) => {
  if (s === undefined) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
};

export function parseLight(text: string): PackStatBlock {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  const sb: PackStatBlock = {
    name: "",
    rank: null,
    rankLabel: "Level",
    hp: null,
    defense: null,
    initBonus: 0,
    speed: "",
    attacks: [],
    traits: [],
    extra: [],
    missing: [],
  };
  for (const line of lines) {
    const kv = line.match(/^(hp|hit points|health|defen[cs]e|def|ac|armor|level|lvl|tier|init(?:iative)?|speed|move)\s*[:=]?\s*([+-]?\d+)(.*)$/i);
    if (kv) {
      const key = kv[1].toLowerCase();
      const v = num(kv[2]);
      if (/^(hp|hit|health)/.test(key)) sb.hp = v;
      else if (/^(def|ac|armor)/.test(key)) sb.defense = v;
      else if (/^(level|lvl|tier)/.test(key)) sb.rank = v;
      else if (/^init/.test(key)) sb.initBonus = v ?? 0;
      else sb.speed = `${kv[2]}${kv[3]}`.trim();
      continue;
    }
    if (!sb.name) {
      sb.name = line.replace(/[:.]$/, "").slice(0, 80);
      continue;
    }
    const atk = /[+-]\s*\d/.test(line) ? parseAttackLine(line) : null;
    if (atk) {
      sb.attacks.push(atk);
      continue;
    }
    const trait = line.match(/^([^.:]{2,40})[.:]\s+(.+)$/);
    sb.traits.push(trait ? { name: trait[1], text: trait[2] } : { name: "", text: line });
  }
  if (!sb.name) sb.name = "Unnamed foe";
  if (sb.hp === null) sb.missing.push("HP");
  if (sb.defense === null) sb.missing.push("Defense");
  if (sb.rank === null) sb.missing.push("Level");
  return sb;
}

export const BANDS: [string, number][] = [
  ["Easy", 0.75],
  ["Fair", 1.25],
  ["Hard", 1.75],
  ["Deadly", Infinity],
];

export const rulesLight: SystemPack = {
  id: "rules-light",
  name: "Rules-light",
  blurb: "Any game with HP, a defense number and attacks. d20 + bonus against a target.",
  defenseLabel: "Defense",
  rankLabel: "Level",
  conditions: ["Down", "Hurt", "Stunned", "Hidden", "Restrained", "Afraid"],
  check(bonus, rng, opts = {}) {
    const mode = opts.mode ?? "normal";
    const formula = mode === "advantage" ? "2d20kh1" : mode === "disadvantage" ? "2d20kl1" : "1d20";
    const r = roll(formula, rng);
    const natural = r.total;
    const total = natural + bonus;
    let outcome: "success" | "failure" | "crit" | "fumble" | undefined;
    if (natural === 20) outcome = "crit";
    else if (natural === 1) outcome = "fumble";
    else if (opts.target !== undefined) outcome = total >= opts.target ? "success" : "failure";
    const sign = bonus >= 0 ? `+ ${bonus}` : `- ${-bonus}`;
    return { total, natural, outcome, text: `${natural} ${sign} = ${total}${opts.target !== undefined ? ` vs ${opts.target}` : ""}` };
  },
  parseText: parseLight,
  encounter(partyLevels, foes) {
    const party = partyLevels.filter((l) => l > 0);
    const budget = party.reduce((a, b) => a + b, 0);
    const spent = foes.reduce((a, f) => a + (f.rank ?? 1), 0);
    const ratio = budget > 0 ? spent / budget : Infinity;
    const band = BANDS.find(([, max]) => ratio <= max)![0];
    return {
      difficulty: budget ? band : "No party",
      scale: Math.min(1, ratio / 2),
      spent,
      budgets: BANDS.filter(([, m]) => Number.isFinite(m)).map(([n, m]) => [n, Math.round(budget * m * 10) / 10]),
      note: "Foe levels added up and compared with the party's total level.",
    };
  },
  toCombatants: (sb, count, idPrefix) => genericCombatants(sb, count, idPrefix),
};
