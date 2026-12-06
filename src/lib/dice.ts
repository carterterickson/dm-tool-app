// Dice engine (T-05.05.01). Pure and seedable, so it is unit-tested.
// Supports: NdM, +/- constants and dice groups, d% and dF-free standard dice,
// keep/drop (kh, kl, dh, dl), advantage/disadvantage shorthand (adv/dis on a d20),
// reroll once below a value (r<2), exploding (!), e.g. "4d6dl1", "2d20kh1+5", "1d20 adv",
// "8d6!", "1d6r<2+3".

export type Rng = () => number;

export type DieRoll = { value: number; dropped?: boolean; rerolledFrom?: number; exploded?: boolean };

export type Term =
  | { kind: "dice"; sign: 1 | -1; count: number; sides: number; rolls: DieRoll[]; total: number; text: string }
  | { kind: "flat"; sign: 1 | -1; value: number; text: string };

export type RollResult = {
  formula: string;
  total: number;
  terms: Term[];
  /** A single d20 that came up 20 (crit) or 1 (fumble), for highlighting. */
  natural?: 1 | 20;
};

const MAX_DICE = 200;
const MAX_SIDES = 1000;
const MAX_EXPLODE = 50;

const TERM = /([+-]?)\s*(?:(\d*)d(\d+|%)((?:kh|kl|dh|dl|k)\d*)?(?:r<(\d+))?(!)?|(\d+))/gy;

export class DiceError extends Error {}

/** Parse and roll. Throws DiceError on anything it can't read. */
export function roll(input: string, rng: Rng = Math.random): RollResult {
  let formula = input.trim().toLowerCase().replace(/\s+/g, " ");
  if (!formula) throw new DiceError("Empty formula");

  // "adv"/"dis" shorthand turns the first plain 1d20 (or bare d20) into 2d20kh1/kl1.
  const adv = /\b(adv|advantage)\b/.test(formula);
  const dis = /\b(dis|disadvantage)\b/.test(formula);
  formula = formula.replace(/\b(adv|advantage|dis|disadvantage)\b/g, "").trim();
  if (adv !== dis) {
    if (!/(^|[^\d])1?d20(?![\dkd!r])/.test(formula)) formula = `1d20${formula && !/^[+-]/.test(formula) ? "+" : ""}${formula}`;
    formula = formula.replace(/(^|[^\d])1?d20(?![\dkd!r])/, `$12d20${adv ? "kh1" : "kl1"}`);
  }
  if (/[\dd%!]\s+[\dd(]/.test(formula)) throw new DiceError("Missing + or - between terms");
  const compact = formula.replace(/\s+/g, "");
  if (!compact) throw new DiceError("Empty formula");

  const terms: Term[] = [];
  TERM.lastIndex = 0;
  let pos = 0;
  while (pos < compact.length) {
    TERM.lastIndex = pos;
    const m = TERM.exec(compact);
    if (!m || m.index !== pos || m[0] === "") throw new DiceError(`Can't read "${compact.slice(pos)}"`);
    const sign: 1 | -1 = m[1] === "-" ? -1 : 1;
    if (terms.length > 0 && !m[1]) throw new DiceError(`Missing + or - before "${m[0]}"`);
    if (m[7] !== undefined) {
      const value = Number(m[7]);
      terms.push({ kind: "flat", sign, value, text: m[0] });
    } else {
      const count = m[2] === "" || m[2] === undefined ? 1 : Number(m[2]);
      const sides = m[3] === "%" ? 100 : Number(m[3]);
      if (count < 1 || count > MAX_DICE) throw new DiceError(`Roll 1 to ${MAX_DICE} dice`);
      if (sides < 2 || sides > MAX_SIDES) throw new DiceError(`Dice need 2 to ${MAX_SIDES} sides`);
      const rerollBelow = m[5] ? Number(m[5]) : 0;
      if (rerollBelow > sides) throw new DiceError("Reroll value is higher than the die");
      const explode = Boolean(m[6]);
      if (explode && sides < 2) throw new DiceError("Can't explode that die");
      const rolls = rollDice(count, sides, rng, rerollBelow, explode);
      applyKeep(rolls, m[4]);
      const total = rolls.filter((r) => !r.dropped).reduce((a, r) => a + r.value, 0);
      terms.push({ kind: "dice", sign, count, sides, rolls, total, text: m[0] });
    }
    pos = TERM.lastIndex;
  }

  const total = terms.reduce((a, t) => a + t.sign * (t.kind === "dice" ? t.total : t.value), 0);
  const d20s = terms.filter((t): t is Extract<Term, { kind: "dice" }> => t.kind === "dice" && t.sides === 20);
  let natural: 1 | 20 | undefined;
  if (d20s.length === 1) {
    const kept = d20s[0].rolls.filter((r) => !r.dropped);
    if (kept.length === 1 && (kept[0].value === 20 || kept[0].value === 1)) natural = kept[0].value as 1 | 20;
  }
  return { formula: compact, total, terms, natural };
}

function die(sides: number, rng: Rng) {
  return Math.floor(rng() * sides) + 1;
}

function rollDice(count: number, sides: number, rng: Rng, rerollBelow: number, explode: boolean): DieRoll[] {
  const out: DieRoll[] = [];
  for (let i = 0; i < count; i++) {
    let value = die(sides, rng);
    const r: DieRoll = { value };
    if (rerollBelow && value < rerollBelow) {
      r.rerolledFrom = value;
      value = die(sides, rng);
      r.value = value;
    }
    out.push(r);
    let chain = 0;
    while (explode && value === sides && chain < MAX_EXPLODE) {
      value = die(sides, rng);
      out.push({ value, exploded: true });
      chain++;
    }
  }
  return out;
}

function applyKeep(rolls: DieRoll[], spec?: string) {
  if (!spec) return;
  const m = spec.match(/^(kh|kl|dh|dl|k)(\d*)$/);
  if (!m) throw new DiceError(`Can't read "${spec}"`);
  const n = m[2] === "" ? 1 : Number(m[2]);
  if (n > rolls.length) throw new DiceError("Keeping or dropping more dice than rolled");
  const order = rolls.map((r, i) => ({ v: r.value, i })).sort((a, b) => a.v - b.v || a.i - b.i);
  const mode = m[1] === "k" ? "kh" : m[1];
  let drop: number[] = [];
  if (mode === "kh") drop = order.slice(0, rolls.length - n).map((o) => o.i);
  if (mode === "kl") drop = order.slice(n).map((o) => o.i);
  if (mode === "dl") drop = order.slice(0, n).map((o) => o.i);
  if (mode === "dh") drop = order.slice(rolls.length - n).map((o) => o.i);
  for (const i of drop) rolls[i].dropped = true;
}

/** True when the text reads as a dice formula (for inline rolls and HP math). */
export function isFormula(text: string): boolean {
  try {
    roll(text, () => 0);
    return true;
  } catch {
    return false;
  }
}

/** Short human text of a result: "2d20kh1+5 → [17, 4̶] + 5 = 22". */
export function describe(r: RollResult): string {
  const parts = r.terms.map((t, i) => {
    const sign = t.sign < 0 ? "- " : i > 0 ? "+ " : "";
    if (t.kind === "flat") return `${sign}${t.value}`;
    const dice = t.rolls.map((d) => (d.dropped ? `~${d.value}~` : String(d.value))).join(", ");
    return `${sign}[${dice}]`;
  });
  return `${parts.join(" ")} = ${r.total}`;
}

/** Deterministic RNG for tests and replays (mulberry32). */
export function seeded(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** RNG that returns the given die faces in order (for exact tests). sides must match. */
export function scripted(faces: number[], sides: number): Rng {
  let i = 0;
  return () => {
    const f = faces[i++ % faces.length];
    return (f - 1 + 0.5) / sides;
  };
}
