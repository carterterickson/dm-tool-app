// Limited-use features (card #496): what a character can only do so many times, when it comes
// back, and what short and long rests reset. 2024 rules (SRD 5.2.1). Pure functions.
import type { Derived } from "./derive";
import type { Sheet5e } from "./types";

export type Reset = "short" | "long";
export type Limited = {
  key: string;
  name: string;
  text: string;
  max: number;
  used: number;
  reset: Reset;
  /** What a short rest gives back when reset is "long" but some comes back early (e.g. one Rage). */
  shortBack?: number | "all";
  /** "pool" counts points (Lay on Hands, Focus Points) instead of boxes. */
  pool?: boolean;
};

const extra = (d: Derived, level: number, k: string) => Number(d.cls?.levels[level - 1]?.extra[k] ?? 0) || 0;

/** Every limited thing on this character, with how much is spent. */
export function limitedFeatures(s: Sheet5e, d: Derived): Limited[] {
  const L = Math.min(20, Math.max(1, s.level));
  const out: Omit<Limited, "used">[] = [];
  const add = (key: string, name: string, text: string, max: number, reset: Reset, more: Partial<Limited> = {}) => {
    if (max > 0) out.push({ key, name, text, max, reset, ...more });
  };
  switch (d.cls?.id) {
    case "barbarian":
      add("rage", "Rage", "Bonus action. Extra damage, resist bludgeoning, piercing and slashing.", extra(d, L, "rage_count"), "long", { shortBack: 1 });
      break;
    case "bard":
      add("bardic-inspiration", "Bardic Inspiration", `Bonus action: an ally gets a d${extra(d, L, "bardic_inspiration_die") || 6} to add to a failed roll.`, Math.max(1, d.mods.cha), "long", L >= 5 ? { shortBack: "all" } : {});
      break;
    case "cleric":
      add("channel-divinity", "Channel Divinity", "Divine Spark or Turn Undead, and your domain's options.", extra(d, L, "channel_divinity_charges"), "long", { shortBack: 1 });
      break;
    case "druid":
      add("wild-shape", "Wild Shape", "Bonus action: become a beast you know.", extra(d, L, "wild_shape_uses"), "long", { shortBack: 1 });
      break;
    case "fighter":
      add("second-wind", "Second Wind", `Bonus action: heal 1d10 + ${L}.`, extra(d, L, "second_wind_uses"), "long", { shortBack: 1 });
      if (L >= 2) add("action-surge", "Action Surge", "Take one more action this turn.", L >= 17 ? 2 : 1, "short");
      if (L >= 9) add("indomitable", "Indomitable", `Reroll a failed save with +${L} to it.`, L >= 17 ? 3 : L >= 13 ? 2 : 1, "long");
      break;
    case "monk":
      add("focus", "Focus Points", "Flurry of Blows, Patient Defense, Step of the Wind.", extra(d, L, "focus_points"), "short", { pool: true });
      break;
    case "paladin":
      add("lay-on-hands", "Lay on Hands", "Bonus action: touch to heal from this pool.", 5 * L, "long", { pool: true });
      if (L >= 3) add("channel-divinity", "Channel Divinity", "Divine Sense and your oath's options.", extra(d, L, "channel_divinity_charges"), "long", { shortBack: 1 });
      break;
    case "ranger":
      add("favored-enemy", "Favored Enemy", "Cast Hunter's Mark without a slot.", extra(d, L, "favored_enemies"), "long");
      break;
    case "sorcerer":
      add("innate-sorcery", "Innate Sorcery", "Bonus action: 1 minute of +1 spell DC and advantage on spell attacks.", 2, "long");
      if (L >= 2) add("sorcery-points", "Sorcery Points", "Spend on Metamagic or turn into spell slots.", extra(d, L, "sorcery_points"), "long", { pool: true });
      break;
    case "warlock":
      if (L >= 2) add("magical-cunning", "Magical Cunning", "1 minute: get back half your Pact slots.", 1, "long");
      break;
    case "wizard":
      add("arcane-recovery", "Arcane Recovery", "On a short rest, get back some spell slots.", 1, "long");
      break;
  }
  const traits = new Set(d.features.flatMap((g) => g.items.map((i) => i.name)));
  if ([...traits].some((t) => t.startsWith("Breath Weapon"))) add("breath-weapon", "Breath Weapon", "Replace one attack with a cone or line of your element.", d.pb, "long");
  if (traits.has("Stonecunning")) add("stonecunning", "Stonecunning", "Bonus action: Tremorsense 60 ft for 10 minutes.", d.pb, "long");
  if (traits.has("Adrenaline Rush")) add("adrenaline-rush", "Adrenaline Rush", "Bonus action: Dash and gain temp HP.", d.pb, "short");
  if (traits.has("Relentless Endurance")) add("relentless-endurance", "Relentless Endurance", "Drop to 1 HP instead of 0.", 1, "long");
  if ([...traits].some((t) => t.startsWith("Giant Ancestry:"))) add("giant-ancestry", "Giant Ancestry", "Your giant power.", d.pb, "long");
  if (traits.has("Large Form") && L >= 5) add("large-form", "Large Form", "Bonus action: become Large for 10 minutes.", 1, "long");
  for (const sp of d.autoSpells.filter((x) => x.level > 0)) add(`free-${sp.name}`, `${sp.name} (free cast)`, sp.uses > 1 ? `Cast ${sp.uses} times without a slot (${sp.source}).` : `Cast once without a slot (${sp.source}).`, sp.uses, "long");
  return out.map((x) => ({ ...x, used: Math.min(x.max, s.uses[x.key] ?? 0) }));
}

/** Spell slots by level with how many are spent. */
/** Spent slots with one level changed. Fills lower levels with 0 so the array is never sparse (a gap fails the live save). */
export function withSlot(used: number[], level: number, n: number): number[] {
  const next = Array.from({ length: Math.max(used.length, level) }, (_, i) => used[i] ?? 0);
  next[level - 1] = Math.max(0, n);
  return next;
}

export function slotRows(s: Sheet5e, d: Derived) {
  return d.slots.flatMap((n, i) => (n ? [{ level: i + 1, max: n, used: Math.min(n, s.slotsUsed[i] ?? 0) }] : []));
}

/** What a short rest gives back, in words, for the rest walk-through. */
export function shortRestBack(s: Sheet5e, d: Derived): string[] {
  const back: string[] = [];
  if (d.pact && slotRows(s, d).some((r) => r.used)) back.push("Pact slots");
  for (const f of limitedFeatures(s, d)) {
    if (!f.used) continue;
    if (f.reset === "short") back.push(f.name);
    else if (f.shortBack === "all") back.push(f.name);
    else if (f.shortBack) back.push(`${f.shortBack} use of ${f.name}`);
  }
  return back;
}

/** Short rest: heal what the spent hit dice rolled, get back short-rest things. */
export function shortRest(s: Sheet5e, d: Derived, spend: { dice: number; healed: number }): Sheet5e {
  const left = s.level - s.hitDiceUsed;
  const dice = Math.max(0, Math.min(left, spend.dice));
  // No dice spent, no healing (a total typed before the dice went back to 0 is ignored).
  const hp = Math.min(d.hpMax, d.hp + (dice > 0 ? Math.max(0, spend.healed) : 0));
  const uses = { ...s.uses };
  for (const f of limitedFeatures(s, d)) {
    if (f.reset === "short" || f.shortBack === "all") delete uses[f.key];
    else if (f.shortBack) uses[f.key] = Math.max(0, f.used - f.shortBack);
  }
  return { ...s, hp, hitDiceUsed: s.hitDiceUsed + dice, uses, slotsUsed: d.pact ? [] : s.slotsUsed };
}

/** Long rest: full HP, every slot, use and hit die back, one less level of Exhaustion. */
export function longRest(s: Sheet5e, d: Derived): Sheet5e {
  return { ...s, hp: d.hpMax, temp: 0, hitDiceUsed: 0, uses: {}, slotsUsed: [], death: { ok: 0, fail: 0 }, exhaustion: Math.max(0, s.exhaustion - 1) };
}

/** Damage takes temp HP first, then HP (never below 0). */
export function takeDamage(s: Sheet5e, d: Derived, n: number): Sheet5e {
  const fromTemp = Math.min(s.temp, n);
  return { ...s, temp: s.temp - fromTemp, hp: Math.max(0, d.hp - (n - fromTemp)) };
}
export const heal = (s: Sheet5e, d: Derived, n: number): Sheet5e => ({ ...s, hp: Math.min(d.hpMax, d.hp + n), death: n > 0 ? { ok: 0, fail: 0 } : s.death });
/** Temp HP don't stack: keep the higher. */
export const setTemp = (s: Sheet5e, n: number): Sheet5e => ({ ...s, temp: Math.max(s.temp, n) });

// ---- Coins (card #532: converter in the Inventory card) ----

export const COINS = ["cp", "sp", "ep", "gp", "pp"] as const;
export type Coin = (typeof COINS)[number];
/** Worth of one coin in copper. */
export const COIN_CP: Record<Coin, number> = { cp: 1, sp: 10, ep: 50, gp: 100, pp: 1000 };

/** Pay `amount` of coin `from` and get the same worth in coin `to`; the leftover stays as copper. */
export function exchange(coins: Record<Coin, number>, amount: number, from: Coin, to: Coin): Record<Coin, number> | null {
  if (amount <= 0 || amount > coins[from] || from === to) return null;
  const worth = amount * COIN_CP[from];
  const got = Math.floor(worth / COIN_CP[to]);
  if (!got) return null;
  const next = { ...coins, [from]: coins[from] - amount };
  next[to] += got;
  next.cp += worth - got * COIN_CP[to];
  // A purse the sheet can save: at most 999,999 of each coin.
  return COINS.every((c) => next[c] <= 999999) ? next : null;
}
