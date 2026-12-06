// Journey planner and downtime (F-04.08). Pure, so it is unit-tested.

import { roll, type Rng } from "@/lib/dice";

export const MODES = [
  { key: "foot", label: "On foot", mpd: 24 },
  { key: "horse", label: "Riding", mpd: 30 },
  { key: "wagon", label: "Wagon or caravan", mpd: 18 },
  { key: "ship", label: "Sailing ship", mpd: 48 },
  { key: "custom", label: "Custom", mpd: 0 },
] as const;

export const PACES = [
  { key: "slow", label: "Slow", factor: 0.75, note: "Can sneak. Easier to forage and spot trouble." },
  { key: "normal", label: "Normal", factor: 1, note: "" },
  { key: "fast", label: "Fast", factor: 1.25, note: "Harder to notice danger. No sneaking." },
] as const;

export const TERRAINS = [
  { key: "easy", label: "Roads and open ground", factor: 1 },
  { key: "rough", label: "Rough: forest, hills, snow", factor: 0.5 },
] as const;

export const CHECKS = [
  { key: "2/day", label: "Twice a day", perDay: 2 },
  { key: "1/day", label: "Once a day", perDay: 1 },
  { key: "1/2days", label: "Every other day", perDay: 0.5 },
  { key: "none", label: "No checks", perDay: 0 },
] as const;

export type JourneyInput = {
  miles: number;
  mode?: string;
  pace?: string;
  terrain?: string;
  /** Miles per day when mode is custom. */
  customMpd?: number;
  checks?: string;
  /** "1 in 6", "18+ on d20", "d20 >= 18". */
  chance?: string;
};

export function milesPerDay(j: Pick<JourneyInput, "mode" | "pace" | "terrain" | "customMpd">): number {
  const mode = MODES.find((m) => m.key === j.mode) ?? MODES[0];
  const base = mode.key === "custom" ? Math.max(0, j.customMpd ?? 0) : mode.mpd;
  // Ships keep their speed whatever the walking pace or terrain.
  if (mode.key === "ship") return base;
  const pace = PACES.find((p) => p.key === j.pace) ?? PACES[1];
  const terrain = TERRAINS.find((t) => t.key === j.terrain) ?? TERRAINS[0];
  return Math.round(base * pace.factor * terrain.factor * 10) / 10;
}

export function journeyDays(j: JourneyInput): number {
  const mpd = milesPerDay(j);
  if (!(j.miles > 0) || !(mpd > 0)) return 0;
  return Math.ceil(j.miles / mpd - 1e-9);
}

export type Chance = { die: number; min: number; label: string };

/** Reads an encounter chance. Default: 1 in 6. */
export function parseChance(text: string | undefined): Chance {
  const t = (text ?? "").trim().toLowerCase();
  const m = t.match(/^(\d{1,2})\s*in\s*(\d{1,3})$/);
  if (m) {
    const n = Number(m[1]);
    const die = Number(m[2]);
    if (die > 1 && n >= 1 && n <= die) return { die, min: die - n + 1, label: `${n} in ${die}` };
  }
  const a = t.match(/^(\d{1,3})\s*\+\s*on\s*d(\d{1,3})$/);
  const b = t.match(/^d(\d{1,3})\s*>=?\s*(\d{1,3})$/);
  if (a || b) {
    const min = Number(a ? a[1] : b![2]);
    const die = Number(a ? a[2] : b![1]);
    if (die > 1 && min >= 1 && min <= die) return { die, min, label: `${min}+ on d${die}` };
  }
  return { die: 6, min: 6, label: "1 in 6" };
}

export type Check = { when: string; roll: number; die: number; hit: boolean; encounter?: string };
export type Day = { n: number; miles: number; weather?: string; checks: Check[]; date?: string };

/** Which checks happen on day n (1-based). */
function checksOn(n: number, perDay: number): string[] {
  if (perDay >= 2) return ["day", "night"];
  if (perDay >= 1) return ["day"];
  if (perDay > 0) return n % 2 === 1 ? ["day"] : [];
  return [];
}

/**
 * Rolls a whole journey day by day: miles covered, weather and encounter checks.
 * Weather and encounters come from callbacks so the caller can use the world's own tables.
 */
export function planJourney(
  j: JourneyInput,
  rng: Rng,
  opts: { weather?: () => string; encounter?: () => string; dateOf?: (dayIndex: number) => string } = {},
): Day[] {
  const total = journeyDays(j);
  const mpd = milesPerDay(j);
  const perDay = (CHECKS.find((c) => c.key === j.checks) ?? CHECKS[1]).perDay;
  const chance = parseChance(j.chance);
  const days: Day[] = [];
  let left = j.miles;
  for (let n = 1; n <= Math.min(total, 365); n++) {
    const miles = Math.round(Math.min(mpd, left) * 10) / 10;
    left -= miles;
    const checks = checksOn(n, perDay).map((when): Check => {
      const r = roll(`1d${chance.die}`, rng).total;
      const hit = r >= chance.min;
      return { when, roll: r, die: chance.die, hit, encounter: hit ? (opts.encounter?.() ?? "Encounter") : undefined };
    });
    days.push({ n, miles, weather: opts.weather?.(), checks, date: opts.dateOf?.(n - 1) });
  }
  return days;
}

/** Plain-text log of a rolled journey, for saving on the journey entry. */
export function journeyLog(days: Day[]): string {
  return days
    .map((d) => {
      const parts = [`Day ${d.n}${d.date ? ` (${d.date})` : ""}: ${d.miles} mi`];
      if (d.weather) parts.push(d.weather);
      for (const c of d.checks) if (c.hit) parts.push(`${c.when === "night" ? "Night" : "Day"} encounter: ${c.encounter}`);
      return parts.join(". ");
    })
    .join("\n");
}

// Downtime (T-04.08.02)

export const ACTIVITIES = [
  { key: "craft", label: "Crafting", hint: "Make an item. Cost and days depend on the item." },
  { key: "research", label: "Research", hint: "Dig up lore in a library or from sages." },
  { key: "carouse", label: "Carousing", hint: "Make contacts, and maybe trouble." },
  { key: "train", label: "Training", hint: "Learn a tool, language or skill over weeks." },
  { key: "work", label: "Working", hint: "Earn a living with a trade." },
  { key: "rest", label: "Recuperating", hint: "Shake off a lingering wound, curse or illness." },
  { key: "crime", label: "Crime", hint: "A job on the side. The law may notice." },
  { key: "faith", label: "Religious service", hint: "Earn favor with a temple." },
  { key: "other", label: "Something else", hint: "Anything the player pitches." },
] as const;

export type Tier = "setback" | "some" | "solid" | "great";
export const TIER_LABEL: Record<Tier, string> = { setback: "Setback", some: "Some progress", solid: "Solid result", great: "Great result" };

const OUTCOMES: Record<string, Record<Tier, string>> = {
  craft: { setback: "Materials wasted. Half the days count.", some: "Progress as planned.", solid: "Ahead of schedule. Save a day.", great: "Fine work. Worth a little more than usual." },
  research: { setback: "A dead end, and someone noticed the questions.", some: "One useful fact.", solid: "Two useful facts.", great: "Two facts and a lead nobody else has." },
  carouse: { setback: "A rival, a debt or a hangover to remember.", some: "One friendly face in town.", solid: "A useful contact who owes a small favor.", great: "Two contacts, one well placed." },
  train: { setback: "A poor teacher. Lose a week.", some: "Steady progress.", solid: "The teacher is impressed.", great: "A breakthrough, and a mentor for life." },
  work: { setback: "Barely covers food and board.", some: "A modest living.", solid: "A comfortable living, plus a little coin.", great: "Well paid, and a regular customer." },
  rest: { setback: "No better yet.", some: "On the mend.", solid: "Recovered.", great: "Recovered, and rested: an edge on the next save." },
  crime: { setback: "Caught, or seen. Trouble follows.", some: "Small take, clean getaway.", solid: "A good take.", great: "A big take, and nobody suspects a thing." },
  faith: { setback: "The clergy are unimpressed.", some: "Quiet favor with the temple.", solid: "The temple owes a small favor.", great: "A priest becomes an ally." },
  other: { setback: "It goes badly.", some: "It mostly works.", solid: "It works well.", great: "Better than hoped." },
};

export function tierOf(total: number): Tier {
  if (total < 10) return "setback";
  if (total < 15) return "some";
  if (total < 21) return "solid";
  return "great";
}

export type DowntimeRoll = { roll: number; total: number; tier: Tier; text: string };

/** One downtime check: d20 + bonus, read in four tiers. */
export function rollDowntime(activity: string, bonus: number, rng: Rng): DowntimeRoll {
  const r = roll("1d20", rng).total;
  const total = r + (Number.isFinite(bonus) ? bonus : 0);
  const tier = tierOf(total);
  return { roll: r, total, tier, text: (OUTCOMES[activity] ?? OUTCOMES.other)[tier] };
}

export type DowntimeRow = { id: string; name: string; fields: Record<string, string>; campaign_id?: string | null };

/** Days of downtime per PC, newest session first inside each. */
export function downtimeByPc(rows: DowntimeRow[]): Map<string, { days: number; rows: DowntimeRow[] }> {
  const out = new Map<string, { days: number; rows: DowntimeRow[] }>();
  for (const r of rows) {
    const pc = r.fields.pc || "";
    const cur = out.get(pc) ?? { days: 0, rows: [] };
    cur.days += Math.max(0, Number(r.fields.days) || 0);
    cur.rows.push(r);
    out.set(pc, cur);
  }
  for (const v of out.values()) v.rows.sort((a, b) => Number(b.fields.session || 0) - Number(a.fields.session || 0));
  return out;
}
