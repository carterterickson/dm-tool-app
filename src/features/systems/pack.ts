// System pack interface (T-12.06.01). The cockpit, combat tracker and encounter tools talk to
// a pack, never to one game's rules directly, so a new system plugs in by adding one pack.

import type { NewCombatant } from "@/features/combat/combat";
import type { Rng } from "@/lib/dice";

export type PackAttack = { name: string; bonus: number | null; damage: string | null; text: string };

/** A system-neutral stat block. `extra` holds anything system-specific worth showing. */
export type PackStatBlock = {
  name: string;
  /** CR in 5e, level in rules-light. Drives encounter math. */
  rank: number | null;
  rankLabel: string;
  hp: number | null;
  defense: number | null;
  initBonus: number;
  speed: string;
  attacks: PackAttack[];
  traits: { name: string; text: string }[];
  extra: [string, string][];
  /** Things the parser couldn't read, so the DM can check the source. */
  missing: string[];
};

export type CheckResult = { total: number; natural: number; text: string; outcome?: "success" | "failure" | "crit" | "fumble" };

export type EncounterResult = {
  difficulty: string;
  /** 0 = trivial … 1 = at the top of the hardest band. */
  scale: number;
  spent: number;
  budgets: [string, number][];
  note: string;
};

export type SystemPack = {
  id: string;
  name: string;
  blurb: string;
  defenseLabel: string;
  rankLabel: string;
  conditions: string[];
  /** Roll a check or attack with a bonus; optional target number. */
  check: (bonus: number, rng: Rng, opts?: { target?: number; mode?: "normal" | "advantage" | "disadvantage" }) => CheckResult;
  /** Read a pasted stat block. Never invents numbers: unknowns go to `missing`. */
  parseText: (text: string) => PackStatBlock;
  /** Read structured data (e.g. a compendium row). */
  fromData?: (data: unknown) => PackStatBlock;
  encounter: (partyLevels: number[], foes: PackStatBlock[]) => EncounterResult;
  toCombatants: (sb: PackStatBlock, count: number, idPrefix?: string) => NewCombatant[];
};

/** Shared helper: numbered combatants from any pack's stat block. */
export function genericCombatants(sb: PackStatBlock, count: number, idPrefix = sb.name.toLowerCase()): NewCombatant[] {
  const hp = sb.hp ?? 1;
  return Array.from({ length: Math.max(1, count) }, (_, i) => ({
    name: count > 1 ? `${sb.name} ${i + 1}` : sb.name,
    side: "foe" as const,
    hp,
    hpMax: hp,
    ac: sb.defense,
    initBonus: sb.initBonus,
    group: count > 1 ? `${idPrefix}:1` : undefined,
    note: sb.missing.length ? `Check: ${sb.missing.join(", ")}` : undefined,
  }));
}

/** "Claw +4 (1d6+2) slashing" or "Bite: +3, 1d8 piercing" → attack. */
export function parseAttackLine(line: string): PackAttack | null {
  const m = line.match(/^\s*(?:attack[s]?\s*[:-]\s*)?([A-Za-z][A-Za-z' -]{0,40}?)\s*[:.,]?\s*([+-]\s*\d{1,2})(?:\s*(?:to hit)?)?\s*[,(;]?\s*(\d+d\d+(?:\s*[+-]\s*\d+)?|\d+)?\)?\s*(.*)$/i);
  if (!m) return null;
  return {
    name: m[1].trim(),
    bonus: Number(m[2].replace(/\s/g, "")),
    damage: m[3] ? m[3].replace(/\s/g, "") : null,
    text: line.trim(),
  };
}
