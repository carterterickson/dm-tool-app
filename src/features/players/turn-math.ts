// My turn counting (issues #415 and #496): what's left of each budget and how far you can still
// move. Pure, so tests can import it without the server actions the board uses.
import type { TurnBudget, TurnCard, TurnOption } from "./aids";
import type { TurnSpell } from "./sheet5e/turn5e";

export type Counted = Exclude<TurnBudget, "free">;
export type Used = { budget: TurnBudget; name: string; dash?: boolean; slot?: number; use?: string; n?: number; grants?: TurnOption["grants"] };
export type TurnState = { used: Used[]; extra: Record<Counted, number>; moved: number };

export const NONE: TurnState = { used: [], extra: { action: 0, bonus: 0, reaction: 0 }, moved: 0 };

const isDash = (u: Used) => !!u.dash || u.name === "Dash" || u.name.endsWith(": Dash");

/** What's left of each budget, after uses and any extras (pure, for tests). */
export function turnLeft(t: Pick<TurnCard, "uses">, s: TurnState) {
  const left = { action: 0, bonus: 0, reaction: 0 } as Record<Counted, number>;
  for (const k of ["action", "bonus", "reaction"] as const) {
    left[k] = t.uses[k] + s.extra[k] - s.used.filter((u) => u.budget === k).length;
  }
  return { left };
}

/** Feet moved and feet left; each Dash adds the speed again (pure, for tests). */
export function moveLeft(speed: number, s: TurnState) {
  const max = speed * (1 + s.used.filter(isDash).length);
  return { max, moved: Math.min(s.moved, max), left: Math.max(0, max - s.moved) };
}


export type SpellPick = { name: string; level: number | null; line: string };

/** Old short sheets: spell names with one line each become simple turn spells. */
export function simpleSpells(picks: SpellPick[]): TurnSpell[] {
  return picks.map((p) => ({ name: p.name, level: p.level ?? 0, budget: "action", time: "", range: "", components: "", duration: "", area: "", check: "", roll: "", text: p.line || "Check this spell in your book.", higher: "", source: "", ritual: false }));
}
