// Running a fight on the battle map (combat-on-the-map picks, Dec 10 2026: layout A, D&D Beyond
// style). Pure helpers, unit-tested: letter names for look-alikes, a free spot for a new token,
// token size from creature size, how bloody a token looks to players, and the TV's turn flags.

import { order, type CombatState, type NewCombatant } from "@/features/combat/combat";
import { hexAt, hexCenter, snapToken, type Grid, type Pt } from "./geometry";
import type { MapState, Token } from "./state";
import { getPack } from "@/features/systems";

/** Cockpit tabs broadcast the live fight here so tokens show HP and the active turn. */
export const COMBAT_CHANNEL = "dm-tool-combat";
/** What travels on COMBAT_CHANNEL. `from: "map"` marks an edit made on a map page. */
export type FightMessage = { combat: CombatState; from?: "map" | "run"; sessionId?: string | null; combatId?: string };

/** Cells across by creature size (Large 2×2, Huge 3×3, Gargantuan 4×4). */
export function sizeCells(size: string | null | undefined): number {
  switch ((size ?? "").toLowerCase()) {
    case "large":
      return 2;
    case "huge":
      return 3;
    case "gargantuan":
      return 4;
    default:
      return 1;
  }
}

const LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
const letter = (i: number) => (i < 26 ? LETTERS[i] : `${LETTERS[Math.floor(i / 26) - 1]}${LETTERS[i % 26]}`);
/** "Ghoul B" → "Ghoul"; "Ghoul" → "Ghoul". */
export const baseName = (name: string) => name.replace(/ (?:[A-Z]{1,2}|\d+)$/, "");

/**
 * Names for `count` new creatures called `name`, lettered like D&D Beyond: the second ghoul makes
 * the first one "Ghoul A" and itself "Ghoul B". Returns the new names and any renames of creatures
 * already in the fight.
 */
export function letterNames(existing: string[], name: string, count: number): { names: string[]; renames: { from: string; to: string }[] } {
  const base = baseName(name);
  const same = existing.filter((n) => baseName(n) === base);
  const used = new Set(same);
  const renames: { from: string; to: string }[] = [];
  if (same.length === 0 && count === 1) return { names: [base], renames };
  if (same.includes(base)) {
    // The lone unlettered one becomes A.
    let i = 0;
    while (used.has(`${base} ${letter(i)}`)) i++;
    renames.push({ from: base, to: `${base} ${letter(i)}` });
    used.delete(base);
    used.add(`${base} ${letter(i)}`);
  }
  const names: string[] = [];
  for (let i = 0; names.length < count; i++) {
    const n = `${base} ${letter(i)}`;
    if (!used.has(n)) {
      names.push(n);
      used.add(n);
    }
  }
  return { names, renames };
}

/**
 * The nearest free spot to `near` for a token `cells` wide: no other token's centre within it.
 * Walks outward ring by ring so new creatures land beside each other, not on top.
 */
export function freeSpot(state: Pick<MapState, "tokens">, grid: Grid, near: Pt, cells: number, bounds: { width: number; height: number }): Pt {
  const step = grid.size;
  const start = snapToken(grid, near, cells);
  const taken = (p: Pt) =>
    state.tokens.some((t) => Math.abs(t.x - p.x) < (step * (t.cells + cells)) / 2 - 1 && Math.abs(t.y - p.y) < (step * (t.cells + cells)) / 2 - 1);
  const inside = (p: Pt) => p.x > 0 && p.y > 0 && p.x < bounds.width && p.y < bounds.height;
  for (let ring = 0; ring < 40; ring++)
    for (let dy = -ring; dy <= ring; dy++)
      for (let dx = -ring; dx <= ring; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== ring) continue;
        const p = snapToken(grid, { x: start.x + dx * step * cells, y: start.y + dy * step * cells }, cells);
        if (inside(p) && !taken(p)) return p;
      }
  return start;
}

/**
 * How hurt a creature looks to players, 0 to 4, never a number: 0 unhurt, 1 scratched,
 * 2 hurt (under 3/4), 3 bloodied (half or less), 4 nearly dead (a quarter or less). Down is 5.
 */
export function bloodLevel(hp: number, max: number): 0 | 1 | 2 | 3 | 4 | 5 {
  if (hp <= 0) return 5;
  if (max <= 0 || hp >= max) return 0;
  const f = hp / max;
  if (f <= 0.25) return 4;
  if (f <= 0.5) return 3;
  if (f <= 0.75) return 2;
  return 1;
}

/** One creature joining the fight from the map: its combatant and its token, linked. */
export function joinFight(
  state: Pick<MapState, "tokens">,
  combat: CombatState,
  grid: Grid,
  near: Pt,
  bounds: { width: number; height: number },
  made: NewCombatant[],
  opts: { cells?: number; img?: string; assetId?: string } = {},
): { combatants: (NewCombatant & { id: string })[]; tokens: Token[]; renames: { id: string; name: string }[] } {
  if (!made.length) return { combatants: [], tokens: [], renames: [] };
  const { names, renames } = letterNames(
    combat.combatants.map((c) => c.name),
    made[0].name,
    made.length,
  );
  const cells = opts.cells ?? 1;
  const placed: Token[] = [];
  const combatants = made.map((c, i) => ({ ...c, name: names[i], id: `c${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}` }));
  for (const c of combatants) {
    const at = freeSpot({ tokens: [...state.tokens, ...placed] }, grid, near, cells, bounds);
    placed.push({ id: `t${c.id.slice(1)}`, name: c.name, ...at, cells, side: c.side, combatantId: c.id, img: opts.img, assetId: opts.assetId });
  }
  const renamed = renames.flatMap((r) => combat.combatants.filter((c) => c.name === r.from).map((c) => ({ id: c.id, name: r.to })));
  return { combatants, tokens: placed, renames: renamed };
}

export type TvTurn = { name: string; color: string; img?: string; active: boolean };

/**
 * The turn order players see across the top of the TV: no HP, and creatures whose token is
 * hidden or under fog are left out (like D&D Beyond's flags skipping hidden monsters).
 */
export function tvTurns(combat: CombatState | null | undefined, visibleTokens: { combatantId?: string; id: string; color: string; img?: string }[], allTokens: Pick<Token, "combatantId">[]): TvTurn[] {
  if (!combat || combat.turn < 0) return [];
  const shown = new Map(visibleTokens.filter((t) => t.combatantId).map((t) => [t.combatantId!, t]));
  const onMap = new Set(allTokens.map((t) => t.combatantId).filter(Boolean));
  // Whoever is up comes first, then the rest of the round: the flags never lose the active one.
  const sorted = order(combat);
  const list = [...sorted.slice(combat.turn), ...sorted.slice(0, combat.turn)];
  const active = sorted[combat.turn]?.id;
  return list
    .filter((c) => !c.dead && !(c.side === "foe" && c.hp <= 0) && (shown.has(c.id) || (c.side === "pc" && !onMap.has(c.id))))
    .map((c) => {
      const t = shown.get(c.id);
      return { name: c.name, color: t?.color ?? (c.side === "pc" ? "#3b6fd1" : "#2f8f6a"), img: t?.img, active: c.id === active };
    });
}

/** Moves a token one cell with the arrow keys (hexes: along the row, or to the row above/below in the same column). */
export function nudge(grid: Grid, t: Pick<Token, "x" | "y" | "cells">, dir: "up" | "down" | "left" | "right"): Pt {
  if (grid.type === "hex") {
    const h = hexAt(grid, t);
    if (dir === "left" || dir === "right") return hexCenter(grid, h.q + (dir === "left" ? -1 : 1), h.r);
    const col = h.q + Math.floor(h.r / 2);
    const r = h.r + (dir === "up" ? -1 : 1);
    return hexCenter(grid, col - Math.floor(r / 2), r);
  }
  const s = grid.size;
  const d = { up: [0, -s], down: [0, s], left: [-s, 0], right: [s, 0] }[dir];
  return snapToken(grid, { x: t.x + d[0], y: t.y + d[1] }, t.cells);
}

/**
 * Difficulty of the foes still standing against the party (D&D Beyond-style rating, 2024 XP
 * budgets). Foes without a CR count as unrated and are listed so the DM knows the rating is low.
 */
export function fightDifficulty(combat: CombatState, levels: number[], system?: string | null) {
  const foes = combat.combatants.filter((c) => c.side === "foe" && !c.dead && c.hp > 0);
  const rated = foes.filter((c) => c.cr != null);
  const r = getPack(system).encounter(
    levels,
    rated.map((c) => ({ name: c.name, rank: c.cr!, rankLabel: "", hp: c.hpMax, defense: c.ac, initBonus: 0, speed: "", attacks: [], traits: [], extra: [], missing: [] })),
  );
  return { ...r, foes: foes.length, unrated: foes.filter((c) => c.cr == null).map((c) => c.name) };
}
