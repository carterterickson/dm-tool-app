// Homebrew balance check (switch plan Stage 7). Pure, so it is unit-tested.
// Reads a stat block's numbers (defense: AC and hit points; offense: damage per round, to-hit and
// save DCs), estimates the challenge rating they fit, and compares that to the CR the DM wrote.
// The per-CR yardstick is measured from the SRD 5.2.1 monsters themselves (srd-monster-stats.json),
// not copied from a book table, so "Fair" means "numbers like official monsters of that CR".

import { armorClass, formatCr, type Ability, type MonsterData } from "./monster";
import { CRS } from "./scaling";
import SRD from "./srd-monster-stats.json";

/** The numbers the check reads off one stat block. */
export type MonsterStats = {
  ac: number;
  hp: number;
  /** Hit points after resistances and immunities (they make it last longer). */
  ehp: number;
  /** Average damage per round over the first three rounds. */
  dpr: number;
  attack: number | null;
  dc: number | null;
};

/** One SRD monster, boiled down: its slug, name, CR, type and the numbers above. */
export type SrdStats = MonsterStats & { id: string; name: string; cr: number; type: string };

export const SRD_STATS = SRD as SrdStats[];

const NUMBER_WORDS: Record<string, number> = { one: 1, once: 1, two: 2, twice: 2, three: 3, thrice: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8 };
// "13 (1d10 + 8)" or fixed damage with no roll, like "Hit: 1 Slashing damage".
const DAMAGE_RE = /(\d+) \(\d+d\d+(?:\s*[+−-]\s*\d+)?\)|\b(\d+) (?:[A-Za-z]+ )?damage\b/g;
const HIT_RES = [/Attack Roll:\s*([+−-]\d+)/gi, /([+−-]\d+) to hit/gi];

/** Average damage written in one ability, e.g. "13 (1d10 + 8) Slashing damage plus 5 (2d4) Fire damage" → 18. Ignores the "Success:" half. */
export function abilityDamage(desc: string): number {
  const failure = desc.split(/\bSuccess:/i)[0];
  let total = 0;
  let last = 0;
  const hits = [...failure.matchAll(DAMAGE_RE)];
  hits.forEach((m, i) => {
    const n = Number(m[1] ?? m[2]);
    const end = m.index! + m[0].length;
    const before = i ? failure.slice(hits[i - 1].index! + hits[i - 1][0].length, m.index) : "";
    const after = failure.slice(end, hits[i + 1]?.index ?? failure.length);
    // "regains 8 (1d10 + 3) Hit Points" is healing, not damage.
    if (/^\s*(?:temporary\s+)?hit points/i.test(after)) return;
    // "7 (1d8 + 3) Slashing damage, or 8 (1d10 + 3) ... with two hands": one or the other, not both.
    if (/^[^.]*\bor\s*$/i.test(before)) {
      if (n > last) {
        total += n - last;
        last = n;
      }
      return;
    }
    // "plus 2 (1d4) ... if the attack roll had Advantage" is situational: count half.
    last = /^[^.]*\bif\b/i.test(after) ? n / 2 : n;
    total += last;
  });
  return total;
}

const isLimited = (a: Ability) =>
  /recharge|\/day|per day/i.test(a.name) || a.usage?.type === "recharge on roll" || a.usage?.type === "per day" || a.usage?.type === "recharge after rest";
const isArea = (a: Ability) => /\beach creature\b|\bcreatures? in (?:a|an|the)\b/i.test(a.desc);
const baseName = (s: string) => s.replace(/\s*\(.*\)\s*$/, "").trim().toLowerCase();

function bestHit(list: Ability[]): number | null {
  let best: number | null = null;
  for (const a of list) {
    const direct = (a as { attack_bonus?: number }).attack_bonus;
    if (typeof direct === "number") best = Math.max(best ?? direct, direct);
    for (const re of HIT_RES)
      for (const m of a.desc.matchAll(re)) {
        const n = Number(m[1].replace("−", "-"));
        best = Math.max(best ?? n, n);
      }
  }
  return best;
}

function bestDc(list: Ability[]): number | null {
  let best: number | null = null;
  for (const a of list) for (const m of a.desc.matchAll(/DC (\d+)/g)) best = Math.max(best ?? 0, Number(m[1]));
  return best;
}

/** Damage of one round of Multiattack: "makes two Rend attacks and one Bite attack", "makes three attacks, using X or Y". */
function multiattackDamage(desc: string, attacks: Ability[], best: number): number {
  const dmg = (name: string) => {
    const n = name.trim().toLowerCase();
    const a = attacks.find((x) => baseName(x.name) === n) ?? attacks.find((x) => n.startsWith(baseName(x.name)) || baseName(x.name).startsWith(n));
    return a ? abilityDamage(a.desc) : null;
  };
  // 2014 style: "makes two attacks: one with its bite and one with its claws".
  const withIts = [...desc.matchAll(/\b(one|two|three|four)\s+with\s+its\s+([a-z'’ ]+?)(?=\s+and\b|[,.;:]|$)/gi)];
  if (withIts.length)
    return withIts.reduce((sum, m) => sum + (NUMBER_WORDS[m[1].toLowerCase()] ?? 1) * (dmg(m[2].replace(/\s+attacks?$/i, "")) ?? best), 0);
  let total = 0;
  let found = false;
  const re = /\b(one|two|three|four|five|six|seven|eight|\d+)\s+([A-Z][\w'’ ]*?\s)?attacks?\b/gi;
  for (const m of desc.matchAll(re)) {
    const count = NUMBER_WORDS[m[1].toLowerCase()] ?? Number(m[1]);
    // "It can replace one attack with ..." swaps an attack; it doesn't add one.
    if (!count || /\breplace\s*$/i.test(desc.slice(0, m.index))) continue;
    const named = m[2]?.trim();
    // "three attacks, using Eldritch Burst or Paralyzing Touch": the best of the named ones.
    const using = !named ? desc.slice(m.index! + m[0].length).match(/^,?\s*using\s+([^.]+)/i) : null;
    let each = named ? dmg(named) : null;
    if (using) {
      const options = using[1].split(/,|\bor\b|\band\b/).map((s) => dmg(s.replace(/in any combination/i, ""))).filter((x): x is number => x !== null);
      if (options.length) each = Math.max(...options);
    }
    total += count * (each ?? best);
    found = true;
  }
  // "uses Frightful Presence" and similar add no damage; "uses Spellcasting" is not counted.
  return found ? total : best;
}

/** How long it lasts and how hard it hits, read from the stat block. Missing numbers count as 0. */
export function monsterStats(m: MonsterData): MonsterStats {
  const ac = armorClass(m) ?? 10;
  const hp = m.hit_points ?? 0;
  const actions = m.actions ?? [];
  const routine = actions.filter((a) => !isLimited(a) && !/^multiattack/i.test(a.name));
  const best = Math.max(0, ...routine.map((a) => abilityDamage(a.desc)));
  const multi = actions.find((a) => /^multiattack/i.test(a.name));
  const round = Math.max(best, multi ? multiattackDamage(multi.desc, routine, best) : 0);
  const nova = Math.max(0, ...actions.filter(isLimited).map((a) => abilityDamage(a.desc) * (isArea(a) ? 2 : 1)));
  const bonus = Math.max(0, ...(m.bonus_actions ?? []).filter((a) => !isLimited(a)).map((a) => abilityDamage(a.desc)));
  const legendary = legendaryDamage(m, routine);
  // Limited moves (breath weapons) land once in the first three rounds; the rest every round.
  const dpr = (Math.max(round, nova) + 2 * round) / 3 + bonus + legendary;

  const all = [...(m.special_abilities ?? []), ...actions, ...(m.bonus_actions ?? []), ...(m.legendary_actions ?? [])];
  return { ac, hp, ehp: hp * defenseMultiplier(m), dpr: Math.round(dpr * 10) / 10, attack: bestHit(all), dc: bestDc(all) };
}

function legendaryDamage(m: MonsterData, routine: Ability[]): number {
  const list = m.legendary_actions ?? [];
  if (!list.length) return 0;
  const uses = Number((m.legendary_actions_intro ?? "").match(/(\d+)/)?.[1] ?? 3);
  const options = list
    .map((a) => {
      const named = a.desc.match(/makes (?:one|an?) ([A-Z][\w'’ ]*?) attack/i)?.[1];
      const ref = named ? routine.find((x) => baseName(x.name) === named.toLowerCase()) : null;
      const cost = Number(a.name.match(/costs (\d) actions/i)?.[1] ?? 1);
      return { dmg: ref ? abilityDamage(ref.desc) : abilityDamage(a.desc), once: /can.t take this action again/i.test(a.desc), cost };
    })
    .filter((o) => o.dmg > 0)
    .sort((a, b) => b.dmg / b.cost - a.dmg / a.cost);
  let left = uses;
  let total = 0;
  for (const o of options) {
    // "(Costs 2 Actions)" spends that many of its uses each time.
    const n = Math.min(o.once ? 1 : Infinity, Math.floor(left / o.cost));
    total += o.dmg * n;
    left -= n * o.cost;
  }
  // Legendary actions come on other creatures' turns and often go to moving: count half.
  return total / 2;
}

const PHYSICAL = /bludgeoning|piercing|slashing/i;

/** Resisting or ignoring weapon damage makes a monster last much longer; one odd resistance barely matters. */
function defenseMultiplier(m: MonsterData): number {
  const res = (m.damage_resistances ?? []).join(", ");
  const imm = (m.damage_immunities ?? []).join(", ");
  const count = (s: string) => (s ? s.split(/,|;|\band\b/).filter((x) => x.trim()).length : 0);
  if (PHYSICAL.test(imm)) return 2;
  if (PHYSICAL.test(res)) return 1.5;
  const n = count(res) + count(imm);
  return n >= 3 ? 1.25 : 1;
}

// ---- The yardstick: what official monsters of each CR look like -------------------------------

type Bench = { cr: number; ehp: number; dpr: number; ac: number; attack: number; dc: number };

const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  return s.length ? (s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2) : NaN;
};

/** Least-squares line through (x, y) points. */
function line(points: [number, number][]) {
  const n = points.length;
  const mx = points.reduce((s, p) => s + p[0], 0) / n;
  const my = points.reduce((s, p) => s + p[1], 0) / n;
  const b = points.reduce((s, p) => s + (p[0] - mx) * (p[1] - my), 0) / points.reduce((s, p) => s + (p[0] - mx) ** 2, 0);
  return (x: number) => my + b * (x - mx);
}

/**
 * Expected numbers for every CR. CR 1 and up: a straight line through the SRD's per-CR medians
 * (hit points and damage grow about linearly with CR), so thin CRs (18, 25–29) still get a value.
 * Below CR 1: the medians themselves.
 */
export function benchmarks(all: SrdStats[] = SRD_STATS): Bench[] {
  // Shape-change forms with no attacks (a vampire's mist) would drag the damage line down.
  const list = all.filter((s) => s.cr === 0 || s.dpr > 0);
  const keys = ["ehp", "dpr", "ac", "attack", "dc"] as const;
  const byCr = new Map<number, SrdStats[]>();
  for (const s of list) byCr.set(s.cr, [...(byCr.get(s.cr) ?? []), s]);
  const med = (cr: number, k: (typeof keys)[number]) => median((byCr.get(cr) ?? []).map((s) => s[k]).filter((v): v is number => typeof v === "number" && v > 0));
  const fits = Object.fromEntries(
    keys.map((k) => {
      const pts = CRS.filter((cr) => cr >= 1 && (byCr.get(cr)?.length ?? 0) >= 2)
        .map((cr) => [cr, med(cr, k)] as [number, number])
        .filter((p) => Number.isFinite(p[1]));
      return [k, line(pts)];
    }),
  ) as Record<(typeof keys)[number], (x: number) => number>;
  const rows = CRS.map((cr) => {
    const row = { cr } as Bench;
    for (const k of keys) row[k] = cr >= 1 ? fits[k](cr) : med(cr, k);
    return row;
  });
  // Keep each column rising so every number maps to exactly one CR.
  for (const k of ["ehp", "dpr"] as const)
    for (let i = 1; i < rows.length; i++) rows[i][k] = Math.max(rows[i][k], rows[i - 1][k] + 0.5);
  return rows;
}

const BENCH = benchmarks();

/** Where a value sits on the CR ladder, as a fractional step (0 = CR 0, 4 = CR 1, 33 = CR 30). */
function stepFor(value: number, column: "ehp" | "dpr", bench: Bench[]): number {
  const v = Math.max(0, value);
  if (v <= bench[0][column]) return v / Math.max(1, bench[0][column]) - 1; // at or below CR 0's median
  for (let i = 1; i < bench.length; i++) {
    const lo = bench[i - 1][column];
    const hi = bench[i][column];
    if (v <= hi) return i - 1 + (v - lo) / (hi - lo);
  }
  const last = bench.length - 1;
  const slope = bench[last][column] - bench[last - 1][column];
  return last + (v - bench[last][column]) / slope;
}

const clampStep = (s: number) => Math.min(CRS.length - 1, Math.max(0, s));
export const crAtStep = (s: number) => CRS[Math.round(clampStep(s))];
/** Ladder step of a CR; anything odd (31, 1/0, NaN) lands on the nearest end. */
const stepOf = (cr: number) => {
  if (!Number.isFinite(cr) || cr <= 0) return 0;
  const i = CRS.findIndex((c) => c >= cr);
  return i >= 0 ? i : CRS.length - 1;
};

export type Verdict = "weak" | "fair" | "strong";

export type Balance = {
  stats: MonsterStats;
  /** The CR the numbers fit, and each half. */
  estimate: number;
  defense: number;
  offense: number;
  /** The CR the DM wrote, or null when it's empty. */
  stated: number | null;
  verdict: Verdict | null;
  /** How far off, in CR steps (positive = stronger than its CR). */
  gap: number;
  tip: string;
  closest: SrdStats[];
};

/** Defense and offense as fractional CR steps. AC nudges defense (3 points ≈ one step); to-hit or DC nudges offense (4 points ≈ one step). */
export function crSteps(s: MonsterStats, bench: Bench[] = BENCH) {
  let def = stepFor(s.ehp, "ehp", bench);
  def += (s.ac - bench[Math.round(clampStep(def))].ac) / 3;
  let off = stepFor(s.dpr, "dpr", bench);
  const row = bench[Math.round(clampStep(off))];
  if (s.attack !== null) off += (s.attack - row.attack) / 4;
  else if (s.dc !== null) off += (s.dc - row.dc) / 4;
  return { def: clampStep(def), off: clampStep(off) };
}

/** The CR a stat block's numbers fit. */
export function estimateCr(m: MonsterData | MonsterStats, bench: Bench[] = BENCH): number {
  const s = "ehp" in m ? m : monsterStats(m);
  const { def, off } = crSteps(s, bench);
  return crAtStep((def + off) / 2);
}

/** Inside this many CR steps of its own CR reads as Fair. */
export const FAIR_STEPS = 1.5;

const round5 = (n: number) => (n >= 20 ? Math.round(n / 5) * 5 : Math.round(n));

/** The full check for the workshop: meter, why, a one-line tip and the 3 closest official monsters. */
export function checkBalance(m: MonsterData, list: SrdStats[] = SRD_STATS): Balance {
  const stats = monsterStats(m);
  const { def, off } = crSteps(stats);
  const estimate = crAtStep((def + off) / 2);
  const cr = m.challenge_rating;
  const stated = typeof cr === "number" && Number.isFinite(cr) && cr >= 0 && cr <= 30 ? cr : null;
  const target = stated ?? estimate;
  const at = stepOf(target);
  const gap = (def + off) / 2 - at;
  const verdict: Verdict | null = stated === null ? null : gap > FAIR_STEPS ? "strong" : gap < -FAIR_STEPS ? "weak" : "fair";
  return { stats, estimate, defense: crAtStep(def), offense: crAtStep(off), stated, verdict, gap, tip: tipFor(stats, def, off, at, verdict, estimate), closest: closest(stats, target, m.type, list) };
}

function tipFor(s: MonsterStats, def: number, off: number, at: number, verdict: Verdict | null, estimate: number): string {
  const row = BENCH[at];
  const cr = formatCr(CRS[at]);
  const mult = s.hp ? s.ehp / s.hp : 1;
  const hpFor = round5(row.ehp / mult);
  const dprFor = round5(row.dpr);
  if (verdict === null) return `Its numbers fit CR ${formatCr(estimate)}. Put that in Challenge rating, or change the numbers to fit the CR you want.`;
  if (verdict === "fair") return `Right for CR ${cr}. To push it, add about ${round5(row.ehp * 0.25 / mult)} HP or ${Math.max(1, Math.round(row.dpr * 0.2))} damage a round.`;
  // Fix the half that's furthest off; the other half usually follows.
  const fixDefense = Math.abs(def - at) >= Math.abs(off - at);
  if (verdict === "strong")
    return fixDefense
      ? `Cut its HP to about ${hpFor} (now ${s.hp}), or call it CR ${formatCr(estimate)}.`
      : `Lower its damage to about ${dprFor} a round (now ${round5(s.dpr)}), or call it CR ${formatCr(estimate)}.`;
  return fixDefense
    ? `Raise its HP to about ${hpFor} (now ${s.hp}), or call it CR ${formatCr(estimate)}.`
    : `Raise its damage to about ${dprFor} a round (now ${round5(s.dpr)}), or call it CR ${formatCr(estimate)}.`;
}

/** The 3 official monsters nearest in CR, then in numbers; same creature type breaks ties. */
export function closest(s: MonsterStats, cr: number, type: string | undefined, list: SrdStats[] = SRD_STATS, n = 3): SrdStats[] {
  const at = stepOf(cr);
  const t = (type ?? "").toLowerCase().split(/[\s(]/)[0];
  const ln = (x: number) => Math.log(Math.max(1, x));
  const score = (o: SrdStats) =>
    Math.abs(stepOf(o.cr) - at) * 1.5 +
    Math.abs(ln(o.ehp) - ln(s.ehp)) +
    Math.abs(ln(o.dpr) - ln(s.dpr)) +
    Math.abs(o.ac - s.ac) / 4 +
    (t && o.type.toLowerCase().startsWith(t) ? 0 : 0.5);
  return [...list].sort((a, b) => score(a) - score(b) || a.name.localeCompare(b.name)).slice(0, n);
}

export { CRS };
