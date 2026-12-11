// Review #548 (Carter, Dec 10): built-in Treasure opens options first, like the 2024 DMG's idea
// that what you find depends on several things at once: how tough the foe or place was, whether
// it's one creature's pockets or a whole hoard, where it's found, and which kinds of treasure you
// want. "A nest lined with a silk cloak (10 gp)" after killing a dragon in its lair is useless.
// Amounts and odds are our own scale in the same spirit, not the book's tables. Magic item names
// are from the 5e System Reference Document. Pure and unit-tested; nothing repeats this session.
import type { SessionPicks } from "./random";

export type TreasureSize = "pockets" | "stash" | "hoard";
export type TreasureTier = "0-4" | "5-10" | "11-16" | "17+";
export type TreasureTheme = "any" | "arcana" | "armaments" | "implements" | "relics";
export type TreasureKind = "coins" | "gems" | "art" | "magic" | "trinkets";
export type Rarity = "common" | "uncommon" | "rare" | "very rare" | "legendary";

export type TreasureOptions = {
  size: TreasureSize;
  tier: TreasureTier;
  /** One of TREASURE_SOURCES, or "" for anywhere. */
  source: string;
  theme: TreasureTheme;
  include: Record<TreasureKind, boolean>;
};

export const TREASURE_SIZES: { value: TreasureSize; label: string; hint: string }[] = [
  { value: "pockets", label: "One creature's pockets", hint: "What one foe or person carries" },
  { value: "stash", label: "A stash", hint: "A chest, a desk, a hidden cache" },
  { value: "hoard", label: "A hoard", hint: "A lair, a vault, a boss's treasure" },
];

export const TREASURE_TIERS: { value: TreasureTier; label: string }[] = [
  { value: "0-4", label: "CR 0-4 (levels 1-4)" },
  { value: "5-10", label: "CR 5-10 (levels 5-10)" },
  { value: "11-16", label: "CR 11-16 (levels 11-16)" },
  { value: "17+", label: "CR 17+ (levels 17-20)" },
];

export const TREASURE_THEMES: { value: TreasureTheme; label: string; hint: string }[] = [
  { value: "any", label: "Any, fits the place", hint: "Leans on who or where it's from" },
  { value: "arcana", label: "Arcana", hint: "Wands, staffs, rings, scrolls" },
  { value: "armaments", label: "Armaments", hint: "Weapons, armour, shields" },
  { value: "implements", label: "Implements", hint: "Useful gear and tools" },
  { value: "relics", label: "Relics", hint: "Holy, ancient or cursed things" },
];

export const TREASURE_KINDS: { value: TreasureKind; label: string }[] = [
  { value: "coins", label: "Coins" },
  { value: "gems", label: "Gems" },
  { value: "art", label: "Art objects" },
  { value: "magic", label: "Magic items" },
  { value: "trinkets", label: "Odds and ends" },
];

export const DEFAULT_TREASURE: TreasureOptions = {
  size: "pockets",
  tier: "0-4",
  source: "",
  theme: "any",
  include: { coins: true, gems: true, art: true, magic: true, trinkets: true },
};

/** Reads saved options, keeping only known values (localStorage can hold anything). */
export function cleanTreasureOptions(raw: unknown): TreasureOptions {
  const o = (raw && typeof raw === "object" ? raw : {}) as Partial<TreasureOptions>;
  const pick = <T extends string>(v: unknown, list: { value: T }[], d: T): T => (list.some((x) => x.value === v) ? (v as T) : d);
  const inc = (o.include && typeof o.include === "object" ? o.include : {}) as Partial<Record<TreasureKind, unknown>>;
  return {
    size: pick(o.size, TREASURE_SIZES, DEFAULT_TREASURE.size),
    tier: pick(o.tier, TREASURE_TIERS, DEFAULT_TREASURE.tier),
    source: typeof o.source === "string" ? o.source.slice(0, 80) : "",
    theme: pick(o.theme, TREASURE_THEMES, DEFAULT_TREASURE.theme),
    include: Object.fromEntries(TREASURE_KINDS.map((k) => [k.value, typeof inc[k.value] === "boolean" ? inc[k.value] : true])) as Record<TreasureKind, boolean>,
  };
}

// --- Scales -----------------------------------------------------------------------------------

const TIER_INDEX: Record<TreasureTier, number> = { "0-4": 0, "5-10": 1, "11-16": 2, "17+": 3 };

/** Coin value in gp, low to high, by size then tier. */
const COINS: Record<TreasureSize, [number, number][]> = {
  pockets: [[2, 25], [25, 150], [150, 900], [900, 5000]],
  stash: [[30, 200], [200, 1500], [1500, 9000], [9000, 40000]],
  hoard: [[200, 1200], [2000, 12000], [20000, 90000], [90000, 400000]],
};

/** How many gems / art objects / magic items, as [min, max], by size then tier. */
const COUNTS: Record<"gems" | "art" | "magic", Record<TreasureSize, [number, number][]>> = {
  gems: { pockets: [[0, 1], [0, 1], [0, 2], [1, 2]], stash: [[1, 3], [1, 4], [2, 5], [2, 6]], hoard: [[2, 6], [3, 8], [4, 10], [5, 12]] },
  art: { pockets: [[0, 0], [0, 1], [0, 1], [0, 1]], stash: [[0, 1], [1, 2], [1, 3], [1, 3]], hoard: [[1, 3], [2, 4], [2, 5], [3, 6]] },
  magic: { pockets: [[0, 1], [0, 1], [0, 1], [1, 1]], stash: [[0, 1], [1, 1], [1, 2], [1, 2]], hoard: [[1, 2], [1, 3], [2, 4], [3, 5]] },
};

/** Chance a "0 to 1" roll gives one, by size (pockets rarely hold a magic item). */
const ONE_CHANCE: Record<TreasureSize, number> = { pockets: 0.25, stash: 0.5, hoard: 1 };

/** Rarity weights by tier. */
const RARITY: Record<TreasureTier, [Rarity, number][]> = {
  "0-4": [["common", 6], ["uncommon", 3], ["rare", 0.5]],
  "5-10": [["common", 2], ["uncommon", 5], ["rare", 3], ["very rare", 0.3]],
  "11-16": [["uncommon", 2], ["rare", 5], ["very rare", 3], ["legendary", 0.3]],
  "17+": [["rare", 2], ["very rare", 5], ["legendary", 3]],
};

/** Gem and art value steps (gp) by tier: what a hoard at that tier mostly holds. */
const GEM_STEPS: number[][] = [[10, 50], [50, 100, 500], [500, 1000], [1000, 5000]];
const ART_STEPS: number[][] = [[25], [25, 250], [250, 750, 2500], [2500, 7500]];

const GEMS: Record<number, string[]> = {
  10: ["azurite", "blue quartz", "hematite", "lapis lazuli", "malachite", "obsidian", "rhodochrosite", "tiger eye", "turquoise", "eye agate"],
  50: ["bloodstone", "carnelian", "chalcedony", "chrysoprase", "citrine", "jasper", "moonstone", "onyx", "zircon", "star rose quartz"],
  100: ["amber", "amethyst", "coral", "garnet", "jade", "jet", "pearl", "spinel", "tourmaline", "chrysoberyl"],
  500: ["alexandrite", "aquamarine", "black pearl", "blue spinel", "peridot", "topaz"],
  1000: ["black opal", "blue sapphire", "emerald", "fire opal", "opal", "star ruby", "star sapphire", "yellow sapphire"],
  5000: ["black sapphire", "diamond", "jacinth", "ruby"],
};

const ART: Record<number, string[]> = {
  25: ["a silver ewer", "a carved bone statuette", "a small gold bracelet", "a cloth-of-gold altar cloth", "a black velvet mask stitched with silver", "a copper chalice with silver filigree", "a pair of engraved bone dice", "a small mirror in a painted wooden frame", "an embroidered silk handkerchief", "a gold locket with a painted portrait"],
  250: ["a gold ring set with bloodstones", "a carved ivory statuette", "a large gold bracelet", "a silver necklace with a gemstone pendant", "a bronze crown", "a silk robe with gold embroidery", "a large well-made tapestry", "a brass mug with jade inlay", "a box of turquoise animal figurines", "a gold bird cage with electrum filigree"],
  750: ["a silver chalice set with moonstones", "a silver-plated steel longsword with jet in the hilt", "a carved harp of exotic wood with ivory inlay", "a small gold idol", "a gold dragon comb set with red garnets", "a bottle stopper cork embossed with gold leaf and set with amethysts", "a ceremonial electrum dagger with a black pearl in the pommel", "a silver and gold brooch", "an obsidian statuette with gold fittings", "a painted gold war mask"],
  2500: ["a fine gold chain set with a fire opal", "an old masterpiece painting", "an embroidered silk and velvet mantle set with moonstones", "a platinum bracelet set with a sapphire", "an embroidered glove set with jewel chips", "a jeweled anklet", "a gold music box", "a gold circlet set with four aquamarines", "an eye patch with a mock eye of sapphire and moonstone", "a necklace string of small pink pearls"],
  7500: ["a jeweled gold crown", "a jeweled platinum ring", "a small gold statuette set with rubies", "a gold cup set with emeralds", "a gold jewelry box with platinum filigree", "a painted gold child's sarcophagus", "a jade game board with solid gold playing pieces", "a bejeweled ivory drinking horn with gold filigree"],
};

type Item = { name: string; theme: Exclude<TreasureTheme, "any"> };
const I = (theme: Item["theme"], names: string[]): Item[] => names.map((name) => ({ name, theme }));

/** Magic items by rarity, each tagged with a theme. Names from the 5e SRD. */
export const MAGIC_ITEMS: Record<Rarity, Item[]> = {
  common: [
    ...I("arcana", ["Spell scroll (cantrip)", "Spell scroll (level 1)"]),
    ...I("implements", ["Potion of Healing", "Potion of Climbing"]),
    ...I("relics", ["Potion of Healing (in a chipped temple vial)"]),
    ...I("armaments", ["Silvered dagger in a fine sheath"]),
  ],
  uncommon: [
    ...I("arcana", ["Wand of Magic Missiles", "Wand of Web", "Pearl of Power", "Spell scroll (level 2)", "Spell scroll (level 3)", "Hat of Disguise", "Wand of Secrets"]),
    ...I("armaments", ["+1 longsword", "+1 shield", "Javelin of Lightning", "Sentinel Shield", "Adamantine armor", "Mithral armor", "+1 shortbow"]),
    ...I("implements", ["Bag of Holding", "Immovable Rod", "Rope of Climbing", "Goggles of Night", "Boots of Elvenkind", "Cloak of Elvenkind", "Potion of Greater Healing", "Decanter of Endless Water"]),
    ...I("relics", ["Cloak of Protection", "Periapt of Wound Closure", "Amulet of Proof against Detection and Location", "Brooch of Shielding", "Driftglobe"]),
  ],
  rare: [
    ...I("arcana", ["Wand of Fireballs", "Wand of Lightning Bolts", "Ring of Spell Storing", "Staff of Healing", "Spell scroll (level 5)", "Wand of Binding"]),
    ...I("armaments", ["Flame Tongue", "+2 longsword", "+1 plate armor", "+1 chain mail", "Mace of Disruption", "Vicious Weapon (battleaxe)", "Arrow-Catching Shield"]),
    ...I("implements", ["Portable Hole", "Rope of Entanglement", "Belt of Dwarvenkind", "Cloak of Displacement", "Potion of Superior Healing", "Folding Boat"]),
    ...I("relics", ["Ring of Protection", "Amulet of Health", "Necklace of Prayer Beads", "Periapt of Proof against Poison", "Mantle of Spell Resistance"]),
  ],
  "very rare": [
    ...I("arcana", ["Staff of Power", "Wand of Polymorph", "Crystal Ball", "Spell scroll (level 7)", "Staff of Thunder and Lightning"]),
    ...I("armaments", ["+3 longsword", "Dancing Sword", "Dwarven Thrower", "Nine Lives Stealer", "+2 plate armor", "Spellguard Shield", "Oathbow"]),
    ...I("implements", ["Carpet of Flying", "Horseshoes of a Zephyr", "Cloak of Arachnida", "Potion of Supreme Healing", "Manual of Bodily Health"]),
    ...I("relics", ["Ring of Regeneration", "Tome of Clear Thought", "Amulet of the Planes", "Candle of Invocation"]),
  ],
  legendary: [
    ...I("arcana", ["Staff of the Magi", "Robe of the Archmagi", "Ring of Three Wishes", "Sphere of Annihilation"]),
    ...I("armaments", ["Vorpal Sword", "Holy Avenger", "Defender", "Armor of Invulnerability", "+3 plate armor", "Luck Blade"]),
    ...I("implements", ["Cubic Gate", "Well of Many Worlds", "Iron Flask"]),
    ...I("relics", ["Talisman of Pure Good", "Talisman of Ultimate Evil", "Hammer of Thunderbolts"]),
  ],
};

/** Who or where leans to a theme when the theme is "any". */
const SOURCE_THEME: Record<string, Exclude<TreasureTheme, "any">> = {
  "A spellcaster": "arcana",
  "A guard or soldier": "armaments",
  "A thief or bandit": "implements",
  "A merchant": "implements",
  "A priest or cultist": "relics",
  "A crypt or tomb": "relics",
  "A noble": "relics",
};

// --- Drawing ----------------------------------------------------------------------------------

type Rng = () => number;
const between = (rng: Rng, [lo, hi]: [number, number]) => lo + Math.floor(rng() * (hi - lo + 1));
const oneOf = <T,>(rng: Rng, list: T[]) => list[Math.floor(rng() * list.length) % list.length];
const gp = (n: number) => `${n.toLocaleString("en-US")} gp`;

function weighted<T>(rng: Rng, list: [T, number][]): T {
  const total = list.reduce((s, [, w]) => s + w, 0);
  let r = rng() * total;
  for (const [v, w] of list) if ((r -= w) < 0) return v;
  return list[list.length - 1][0];
}

/** Rounds coin amounts to amounts a DM would say out loud. */
const round = (n: number) => (n >= 10000 ? Math.round(n / 500) * 500 : n >= 1000 ? Math.round(n / 50) * 50 : n >= 100 ? Math.round(n / 5) * 5 : n);

/** Coins as a short line in the coins people would carry at that value: copper and silver low, platinum high. */
export function coinLine(value: number, rng: Rng): string {
  const v = Math.max(1, round(value));
  if (v < 10) {
    const sp = between(rng, [2, 30]);
    return `${v} gp, ${sp} sp`;
  }
  if (v < 1000) {
    // About a fifth of it in silver.
    const sp = Math.max(10, Math.round((v * 2) / 10) * 10);
    return `${(v - sp / 10).toLocaleString("en-US")} gp, ${sp.toLocaleString("en-US")} sp`;
  }
  const pp = Math.round(v * 0.04);
  return `${(v - pp * 10).toLocaleString("en-US")} gp, ${pp.toLocaleString("en-US")} pp`;
}

export type TreasureLine = { kind: TreasureKind; text: string; value?: number };
export type TreasureResult = { lines: TreasureLine[]; valueGp: number; text: string; picks: SessionPicks };

/** Draws from `list` without anything in `used`; starts over when everything was used. */
function fresh<T>(rng: Rng, list: T[], used: Set<string>, key: (t: T) => string): T {
  let left = list.filter((t) => !used.has(key(t)));
  // The pool ran out: start a new no-repeat round for this pool only (Codex on #582).
  if (!left.length) {
    for (const t of list) used.delete(key(t));
    left = list;
  }
  const pick = oneOf(rng, left);
  used.add(key(pick));
  return pick;
}

/** A short summary for the history list and the session log. */
export function treasureLabel(o: TreasureOptions): string {
  const size = o.size === "pockets" ? "pockets" : o.size === "stash" ? "stash" : "hoard";
  return `Treasure · ${o.source ? `${o.source.toLowerCase()}, ` : ""}${size}, CR ${o.tier}`;
}

/**
 * One treasure find. `trinket` draws an odd-and-end that fits the source (the "Treasure: <source>"
 * lists, with the same no-repeat memory). Magic items, gems and art don't repeat this session either.
 */
export function drawTreasure(o: TreasureOptions, rng: Rng, picks: SessionPicks, trinket: (p: SessionPicks) => { text: string; picks: SessionPicks }): TreasureResult {
  const t = TIER_INDEX[o.tier];
  const used: Record<string, string[]> = Object.create(null);
  for (const [k, v] of Object.entries(picks.used ?? {})) if (Array.isArray(v)) used[k] = [...v];
  const set = (k: string) => new Set(used[k] ?? []);
  const save = (k: string, s: Set<string>) => (used[k] = [...s].slice(-300));
  const lines: TreasureLine[] = [];
  const count = (which: "gems" | "art" | "magic") => {
    const [lo, hi] = COUNTS[which][o.size][t];
    if (hi === 1 && lo === 0) return rng() < ONE_CHANCE[o.size] ? 1 : 0;
    return between(rng, [lo, hi]);
  };

  if (o.include.coins) {
    const value = between(rng, COINS[o.size][t]);
    lines.push({ kind: "coins", text: coinLine(value, rng), value: round(value) });
  }
  if (o.include.gems) {
    const n = count("gems");
    const seen = set("treasure:gems");
    const byValue = new Map<number, string[]>();
    for (let i = 0; i < n; i++) {
      const step = oneOf(rng, GEM_STEPS[t]);
      byValue.set(step, [...(byValue.get(step) ?? []), fresh(rng, GEMS[step], seen, (g) => g)]);
    }
    save("treasure:gems", seen);
    for (const [v, names] of [...byValue].sort((a, b) => b[0] - a[0])) {
      lines.push({ kind: "gems", text: `${names.length} ${names.length === 1 ? "gem" : "gems"} worth ${gp(v)} each: ${names.join(", ")}`, value: v * names.length });
    }
  }
  if (o.include.art) {
    const n = count("art");
    const seen = set("treasure:art");
    for (let i = 0; i < n; i++) {
      const step = oneOf(rng, ART_STEPS[t]);
      const name = fresh(rng, ART[step], seen, (a) => a);
      lines.push({ kind: "art", text: `${name[0].toUpperCase()}${name.slice(1)} (${gp(step)})`, value: step });
    }
    save("treasure:art", seen);
  }
  if (o.include.magic) {
    const n = count("magic");
    const theme = o.theme !== "any" ? o.theme : SOURCE_THEME[o.source];
    const seen = set("treasure:magic");
    for (let i = 0; i < n; i++) {
      const rarity = weighted(rng, RARITY[o.tier]);
      const all = MAGIC_ITEMS[rarity];
      // A theme leans the draw (3 in 4), so a spellcaster's hoard can still hold a sword.
      const themed = theme && (o.theme !== "any" || rng() < 0.75) ? all.filter((x) => x.theme === theme) : all;
      const item = fresh(rng, themed.length ? themed : all, seen, (x) => x.name);
      lines.push({ kind: "magic", text: `${item.name} (${rarity})` });
    }
    save("treasure:magic", seen);
  }
  let after: SessionPicks = { used, results: picks.results ?? [] };
  if (o.include.trinkets) {
    const n = o.size === "hoard" ? 2 : 1;
    for (let i = 0; i < n; i++) {
      // rollOn keeps every key it was given, so the gem, art and magic memory carries through.
      const got = trinket(after);
      after = got.picks;
      if (got.text.trim()) lines.push({ kind: "trinkets", text: got.text.trim() });
    }
  }
  if (!lines.length) lines.push({ kind: "coins", text: "Nothing of value. Pick at least one kind of treasure." });
  const valueGp = lines.reduce((s, l) => s + (l.value ?? 0), 0);
  const text = lines.map((l) => l.text).join("\n");
  return { lines, valueGp, text, picks: { used: after.used, results: [...after.results, text].slice(-500) } };
}
