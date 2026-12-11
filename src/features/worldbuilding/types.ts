// M6 worldbuilding entity types (F-02.03, F-02.04, F-02.05, F-02.09, F-02.10, F-09.04).
// Kept out of lore/registry.ts so other threads can edit that file without conflicts.
// Structured lists (names, inventory, treasure rows, relations) are plain text, one entry per
// line, parsed by the pure helpers in this folder. No new tables or migrations.

import type { FieldDef, TypeDef } from "@/features/lore/registry";

export const MOODS = ["tavern", "combat", "dungeon", "tense", "sad", "travel", "town", "boss", "calm"];

export const PLANE_KINDS = ["material", "inner", "outer", "transitive", "demiplane", "other"];

export const WORLDBUILDING_TYPES: TypeDef[] = [
  {
    key: "culture",
    label: "Culture",
    plural: "Cultures",
    badge: "Cu",
    scope: "world",
    statuses: ["thriving", "declining", "scattered", "extinct"],
    summaryHint: "Who these people are in one line",
    fields: [
      { key: "values", label: "Values", kind: "text", hint: "Honor, thrift, the sea" },
      { key: "customs", label: "Customs and greetings", kind: "long", hint: "Touch foreheads; never refuse salt" },
      { key: "look", label: "Look, dress and food", kind: "long" },
      { key: "taboos", label: "Taboos and conflicts", kind: "long" },
      { key: "gameable", label: "One gameable detail", kind: "text", hint: "Something the party can use or trip over" },
      { key: "given_names", label: "Given names (samples)", kind: "long", hint: "Comma or line separated. 8+ samples make better names" },
      { key: "family_names", label: "Family names (samples)", kind: "long" },
      { key: "place_names", label: "Place names (samples)", kind: "long" },
      { key: "language", label: "Language", kind: "link", linkTypes: ["language"] },
    ],
  },
  {
    key: "language",
    label: "Language",
    plural: "Languages",
    badge: "La",
    scope: "world",
    statuses: ["living", "dead", "secret"],
    summaryHint: "How it sounds in one line",
    fields: [
      { key: "script", label: "Script", kind: "text", hint: "Runic, knotted cords, none" },
      { key: "speakers", label: "Who speaks it", kind: "text" },
      { key: "phrases", label: "Sample phrases", kind: "long", hint: "One per line: phrase = meaning" },
      { key: "glossary", label: "Glossary", kind: "long", hint: "One per line: word = meaning" },
    ],
  },
  {
    key: "church",
    label: "Church or cult",
    plural: "Churches and cults",
    badge: "Ch",
    scope: "world",
    statuses: ["active", "persecuted", "underground", "fallen"],
    summaryHint: "Who they are in one line",
    fields: [
      { key: "deity", label: "Worships", kind: "link", linkTypes: ["deity"] },
      { key: "ranks", label: "Clergy ranks", kind: "long", hint: "Highest first, one per line" },
      { key: "seat", label: "Seat of power", kind: "link", linkTypes: ["location"] },
      { key: "goal", label: "What the church wants", kind: "text" },
      { key: "rot", label: "What's rotten inside", kind: "long", dm: true },
    ],
  },
  {
    key: "magic",
    label: "Magic system",
    plural: "Magic systems",
    badge: "Mg",
    scope: "world",
    statuses: ["common", "rare", "forbidden", "lost"],
    summaryHint: "How magic works in one line",
    fields: [
      { key: "hardness", label: "Soft or hard", kind: "select", options: ["1 soft (mysterious)", "2", "3 balanced", "4", "5 hard (strict rules)"] },
      { key: "source", label: "Where it comes from", kind: "text" },
      { key: "costs", label: "Costs and limits", kind: "long" },
      { key: "who", label: "Who can use it", kind: "text" },
      { key: "forbidden", label: "What's forbidden", kind: "long" },
      { key: "commoners", label: "How commoners see it", kind: "text" },
      { key: "truth", label: "The truth behind it", kind: "long", dm: true },
    ],
  },
  {
    key: "house_rule",
    label: "House rule",
    plural: "House rules",
    badge: "HR",
    scope: "world",
    statuses: ["active", "trial", "retired"],
    summaryHint: "The rule in one line, as you'd say it at the table",
    fields: [
      { key: "topic", label: "Topic", kind: "select", options: ["combat", "magic", "rest", "death", "skills", "economy", "character", "other"] },
      { key: "detail", label: "Details", kind: "long" },
      { key: "quick", label: "Show in cockpit quick reference", kind: "select", options: ["yes", "no"] },
    ],
  },
  {
    key: "setting",
    label: "World rules",
    plural: "World rules",
    badge: "W",
    scope: "world",
    statuses: [],
    summaryHint: "The world in one line",
    fields: [
      { key: "system", label: "Game system", kind: "select", options: ["dnd5e", "rules-light"], hint: "Stat blocks, rolls and encounter math" },
      { key: "tech", label: "Technology level", kind: "text", hint: "Sails and crossbows, no gunpowder" },
      { key: "travel", label: "Travel speed", kind: "text", hint: "24 miles a day on foot, 40 by horse" },
      { key: "currency", label: "Currency", kind: "long", hint: "One per line, smallest worth 1. e.g. cp = 1, sp = 10, gp = 100" },
      { key: "laws", label: "Laws and customs everyone knows", kind: "long" },
    ],
  },
  {
    // World rules (switch plan Stage 6): one law of the world per entry, under a topic. The buddy
    // checks new lore against confirmed ones. AI drafts wait as "draft" until the DM confirms.
    key: "world_rule",
    label: "World rule",
    plural: "World rules",
    badge: "WR",
    scope: "world",
    statuses: ["confirmed", "draft", "retired"],
    summaryHint: "The rule in one sentence",
    fields: [
      { key: "topic", label: "Topic", kind: "select", options: ["magic", "gods", "tech", "death", "travel", "calendar", "tone"] },
      { key: "exceptions", label: "Exceptions", kind: "long", hint: "Who or what can break it, and what that costs" },
      { key: "based_on", label: "Based on", kind: "long", hint: "Entries this rule comes from. Use @ to link them" },
    ],
  },
  {
    key: "shop",
    label: "Shop",
    plural: "Shops",
    badge: "$",
    scope: "world",
    statuses: ["open", "closed", "burned"],
    summaryHint: "What they sell, in one line",
    fields: [
      { key: "owner", label: "Owner", kind: "link", linkTypes: ["npc"] },
      { key: "where", label: "Where", kind: "link", linkTypes: ["location"] },
      { key: "inventory", label: "Inventory", kind: "long", hint: "One per line: item | price | stock, e.g. Rope (50 ft) | 1 gp | 5" },
      { key: "markup", label: "Price modifier %", kind: "number", hint: "100 = list price, 120 = 20% over" },
      { key: "restock", label: "Restock rule", kind: "text", hint: "Every market day; after the caravan arrives" },
      { key: "fence", label: "Buys stolen goods?", kind: "long", dm: true },
    ],
  },
  {
    key: "treasure_table",
    label: "Treasure table",
    plural: "Treasure tables",
    badge: "Tt",
    scope: "world",
    statuses: [],
    summaryHint: "When to roll it, in one line",
    fields: [
      { key: "tier", label: "Tier", kind: "select", options: ["1 (levels 1–4)", "2 (levels 5–10)", "3 (levels 11–16)", "4 (levels 17–20)"] },
      { key: "die", label: "Die", kind: "text", hint: "d100, d20, 2d6. Empty = one row per entry" },
      { key: "rows", label: "Rows", kind: "long", hint: "One per line: range | result, e.g. 01-30 | 2d6 × 10 gp, or just the result" },
    ],
  },
  {
    key: "journey",
    label: "Journey",
    plural: "Journeys",
    badge: "Jo",
    scope: "campaign",
    statuses: ["planned", "underway", "done"],
    summaryHint: "Where and why, in one line",
    fields: [
      { key: "from", label: "From", kind: "link", linkTypes: ["location"] },
      { key: "to", label: "To", kind: "link", linkTypes: ["location"] },
      { key: "miles", label: "Miles", kind: "number" },
      { key: "mode", label: "Travel by", kind: "select", options: ["foot", "horse", "wagon", "ship", "custom"] },
      { key: "mpd", label: "Miles per day (custom)", kind: "number" },
      { key: "pace", label: "Pace", kind: "select", options: ["slow", "normal", "fast"] },
      { key: "terrain", label: "Terrain", kind: "select", options: ["easy", "rough"] },
      { key: "checks", label: "Encounter checks", kind: "select", options: ["2/day", "1/day", "1/2days", "none"] },
      { key: "chance", label: "Encounter chance", kind: "text", hint: "1 in 6, or 18+ on d20" },
      { key: "region", label: "Through", kind: "link", linkTypes: ["location", "culture"], hint: "Uses that region's Weather and Encounters tables" },
      { key: "log", label: "Trip log", kind: "long" },
    ],
  },
  {
    key: "downtime",
    label: "Downtime",
    plural: "Downtime",
    badge: "Dt",
    scope: "campaign",
    statuses: [],
    summaryHint: "What they did, in one line",
    fields: [
      { key: "pc", label: "Character", kind: "link", linkTypes: ["pc"] },
      { key: "activity", label: "Activity", kind: "select", options: ["craft", "research", "carouse", "train", "work", "rest", "crime", "faith", "other"] },
      { key: "days", label: "Days", kind: "number" },
      { key: "cost", label: "Cost", kind: "text", hint: "50 gp" },
      { key: "result", label: "Result", kind: "long" },
      { key: "session", label: "Session", kind: "number" },
    ],
  },
  {
    key: "renown",
    label: "Renown",
    plural: "Renown",
    badge: "Rn",
    scope: "campaign",
    statuses: [],
    summaryHint: "How they see the party, in one line",
    fields: [
      { key: "toward", label: "With", kind: "link", linkTypes: ["faction", "location"] },
      { key: "score", label: "Score (−10 to 10)", kind: "number" },
      { key: "perks", label: "Perks and penalties", kind: "long", hint: "One per line: 5 | Free lodging at any chapterhouse, or -6 | Shot on sight" },
      { key: "log", label: "History", kind: "long" },
      { key: "applied", label: "Handled consequences", kind: "text", hint: "Filled in for you" },
    ],
  },
  {
    key: "random_table",
    label: "Random table",
    plural: "Random tables",
    badge: "Rt",
    scope: "world",
    statuses: [],
    summaryHint: "When to roll it, in one line",
    fields: [
      { key: "rows", label: "Entries", kind: "long", hint: "One per line. Weight with “3x Fog”, ranges with “1-4 | Fog”. Nest with {{table:Names}}, roll dice with 2d6" },
      { key: "die", label: "Die", kind: "text", hint: "Only for ranged rows: d20, 2d6. Empty = one entry each" },
      { key: "where", label: "Only in", kind: "link", linkTypes: ["location", "culture"], hint: "A region or culture. Its tables win over same-named ones" },
    ],
  },
  {
    key: "loot",
    label: "Loot",
    plural: "Loot log",
    badge: "Lt",
    scope: "campaign",
    statuses: ["held", "sold", "spent", "lost"],
    summaryHint: "What they got, e.g. “Silver dagger and 40 gp”",
    fields: [
      { key: "who", label: "Who took it", kind: "link", linkTypes: ["pc"] },
      { key: "value", label: "Value", kind: "text", hint: "e.g. 40 gp. Party coin: leave “Who” empty" },
      { key: "session", label: "Session", kind: "number" },
      { key: "item", label: "Item entry", kind: "link", linkTypes: ["item"] },
    ],
  },
  {
    key: "plane",
    label: "Plane",
    plural: "Planes",
    badge: "Pl",
    scope: "world",
    statuses: ["reachable", "sealed", "lost", "unknown"],
    summaryHint: "What it's like in one line",
    fields: [
      { key: "kind", label: "Kind", kind: "select", options: PLANE_KINDS },
      { key: "traits", label: "Traits", kind: "long", hint: "Gravity, time, magic, mood" },
      { key: "connections", label: "Connected to", kind: "long", hint: "Type @ to link each connected plane, one per line. Add a word after it: “@Feywild via the mushroom rings”" },
      { key: "ruler", label: "Ruler or patron", kind: "link", linkTypes: ["deity", "npc", "faction"] },
      { key: "secret", label: "What nobody knows", kind: "long", dm: true },
    ],
  },
  {
    key: "mood",
    label: "Sound",
    plural: "Sounds",
    badge: "♪",
    scope: "world",
    statuses: [],
    summaryHint: "What it sounds like, in one line",
    fields: [
      { key: "mood", label: "Mood", kind: "select", options: MOODS },
      { key: "url", label: "Link", kind: "text", hint: "YouTube, Spotify, Tabletop Audio or an audio file URL" },
      { key: "for", label: "Used for", kind: "link", linkTypes: ["location", "npc", "faction", "plane"] },
    ],
  },
  {
    key: "calendar",
    label: "Calendar",
    plural: "Calendars",
    badge: "Ca",
    scope: "world",
    statuses: [],
    summaryHint: "Whose calendar this is, in one line",
    fields: [
      { key: "today", label: "Today's date", kind: "text", hint: "e.g. 12 Deepfrost 1203. Advance it from the calendar page" },
      { key: "months", label: "Months", kind: "long", hint: "One per line: name and days, e.g. Deepfrost 30" },
      { key: "weekdays", label: "Weekdays", kind: "text", hint: "Comma separated" },
      { key: "leap", label: "Leap rule", kind: "text", hint: "e.g. every 4 years, February +1" },
      { key: "moons", label: "Moons", kind: "long", hint: "One per line: name and cycle in days, e.g. Pale Moon 30 (add “offset 5” to shift)" },
      { key: "seasons", label: "Seasons", kind: "long", hint: "One per line: Spring = Seedtime 1" },
      { key: "holidays", label: "Holidays", kind: "long", hint: "One per line: Midwinter = Deepfrost 15" },
      { key: "eras", label: "Ages and eras", kind: "long", hint: "One per line: Age of Ash = 0-1200 (leave the end empty for “now”)" },
    ],
  },
  {
    key: "event",
    label: "Event",
    plural: "Events",
    badge: "Ev",
    scope: "world",
    statuses: ["happened", "rumored", "planned", "offscreen"],
    summaryHint: "What happened, in one line",
    fields: [
      { key: "date", label: "In-world date", kind: "text", hint: "12 Deepfrost 1203, or just a year" },
      { key: "end", label: "Ends", kind: "text", hint: "For wars, reigns and other spans" },
      { key: "place", label: "Where", kind: "link", linkTypes: ["location"] },
      { key: "who", label: "Who was involved", kind: "long", hint: "Type @ to link people and factions" },
      { key: "truth", label: "What really happened", kind: "long", dm: true },
    ],
  },
  {
    key: "contradiction",
    label: "Contradiction",
    plural: "Contradictions",
    badge: "!",
    scope: "world",
    statuses: ["open", "resolved"],
    summaryHint: "The clash in one line, e.g. “Two different fathers for Ysolde”",
    fields: [
      { key: "a", label: "One fact is in", kind: "link" },
      { key: "b", label: "The other is in", kind: "link" },
      { key: "resolution", label: "How it was settled", kind: "long" },
    ],
  },
  {
    // Encounter builder (F-04.05). The builder at /w/…/c/…/encounters/<id> edits "foes";
    // the line format is in features/encounters/encounter.ts.
    key: "encounter",
    label: "Encounter",
    plural: "Encounters",
    badge: "En",
    scope: "campaign",
    statuses: ["planned", "ready", "used", "skipped"],
    summaryHint: "Who, where and why in one line",
    fields: [
      { key: "location", label: "Where", kind: "link", linkTypes: ["location"] },
      { key: "terrain", label: "Terrain and features", kind: "long", hint: "Cover, hazards, light, high ground" },
      { key: "foes", label: "Monsters", kind: "long", dm: true, hint: "One group per line: 4 × Goblin Warrior (round 3) — tactics" },
      { key: "tactics", label: "Tactics", kind: "long", dm: true, hint: "How they fight as a group" },
      { key: "morale", label: "Morale and retreat", kind: "text", dm: true, hint: "Flee at half strength; surrender if the boss falls" },
      { key: "treasure", label: "Treasure", kind: "text", dm: true },
    ],
  },
  {
    // Scenes (F-04.04): prepared scenes the cockpit shows as cards, in a suggested order.
    // Dialogue and outcomes use @mentions; see features/scenes/scene.ts.
    key: "scene",
    label: "Scene",
    plural: "Scenes",
    badge: "Sc",
    scope: "campaign",
    statuses: ["ready", "maybe", "played", "skipped"],
    summaryHint: "What happens, in one line",
    fields: [
      { key: "kind", label: "Kind", kind: "select", options: ["social", "combat", "exploration", "puzzle", "travel"] },
      { key: "goal", label: "Goal", kind: "text", hint: "What the party is trying to do here" },
      { key: "location", label: "Where", kind: "link", linkTypes: ["location"] },
      { key: "cast", label: "Who's here", kind: "long", hint: "@mention the NPCs" },
      { key: "read_aloud", label: "Read aloud", kind: "long", dm: true, hint: "Boxed text you read to the table" },
      { key: "dialogue", label: "Dialogue", kind: "long", dm: true, hint: "One per line. @[NPC]: line. If they threaten: response" },
      { key: "outcomes", label: "Possible outcomes", kind: "long", dm: true, hint: "One per line. @mention the secret, clock or consequence it touches" },
      { key: "order", label: "Order", kind: "number", hint: "Suggested order; scenes can happen in any order" },
    ],
  },
  {
    // Session zero (F-02.02): one guide per campaign, shared with the party. Edited at /w/…/c/…/zero.
    key: "campaign_guide",
    label: "Campaign guide",
    plural: "Campaign guides",
    badge: "Gd",
    scope: "campaign",
    statuses: ["draft", "shared"],
    summaryHint: "The campaign pitch in one sentence",
    fields: [
      { key: "tone", label: "Tone", kind: "long", hint: "Grim and grounded, with room for jokes" },
      { key: "party_size", label: "Players", kind: "text", hint: "How many players, e.g. 4" },
      { key: "start_level", label: "Starting level", kind: "text", hint: "The level the characters start at, e.g. 3" },
      { key: "char_rules", label: "Character creation", kind: "long", hint: "Level, ability scores, allowed books, backgrounds" },
      { key: "table_rules", label: "Table rules", kind: "long", hint: "Phones, rolling in the open, PvP" },
      { key: "schedule", label: "Schedule", kind: "text", hint: "Every other Friday, 6–10 pm" },
      { key: "lines", label: "Lines (never in the game)", kind: "long", hint: "One per line" },
      { key: "veils", label: "Veils (off screen only)", kind: "long", hint: "One per line" },
      { key: "x_card", label: "How we pause a scene", kind: "long" },
      { key: "check_ins", label: "Check-ins", kind: "text" },
      // Built together at Session −1/0 (src/features/zero/build.ts), shared with the party.
      { key: "givens", label: "Givens", kind: "long" },
      { key: "genre_favorites", label: "Favorites", kind: "long" },
      { key: "genre", label: "Genre statement", kind: "long" },
      { key: "genre_name", label: "Working name", kind: "text" },
      { key: "features", label: "Setting features", kind: "long" },
      { key: "conflicts", label: "Conflicts", kind: "long" },
      { key: "conflicts_picked", label: "Conflicts we start with", kind: "long" },
      { key: "session_one", label: "Conflict for session 1", kind: "text" },
      // Written on Campaign start; DM-only so the opening scene's secrets stay out of the player wiki.
      { key: "start_situation", label: "Start situation", kind: "long", dm: true, hint: "Where the story opens and what just went wrong" },
    ],
  },
];

/** Extra deity fields (T-02.04.01) and culture links on NPCs and places (T-02.03.04). */
const EXTRA_FIELDS: Record<string, FieldDef[]> = {
  deity: [
    { key: "temper", label: "Temper", kind: "text", hint: "Stern, playful, indifferent" },
    { key: "dogma", label: "Dogma", kind: "long" },
    { key: "holy_days", label: "Holy days", kind: "text" },
    { key: "wants", label: "What they want now", kind: "text" },
    { key: "plane", label: "Home plane", kind: "link", linkTypes: ["plane"] },
    { key: "relations", label: "Relations with other gods", kind: "long", hint: "One per line: @God then ally, rival, lover, parent, child or enemy" },
  ],
  // Party quick stats (T-12.07.01)
  pc: [
    { key: "passive_insight", label: "Passive Insight", kind: "number" },
    { key: "passive_investigation", label: "Passive Investigation", kind: "number" },
    { key: "speed", label: "Speed (ft)", kind: "number" },
    { key: "saves", label: "Saving throws", kind: "text", hint: "Str +5, Con +4" },
    // Party bonds (T-02.02.05): one per line, "@[Mira](id) — how they know each other".
    { key: "bonds", label: "Party bonds", kind: "long", hint: "How this PC knows the others. One per line: @Mira — grew up on the same street" },
  ],
  consequence: [{ key: "renown", label: "Party standing with who it affects", kind: "select", options: ["+2", "+1", "-1", "-2"], hint: "Suggests a renown change when that faction or region has a track" }],
  npc: [
    { key: "culture", label: "Culture", kind: "link", linkTypes: ["culture"] },
    // NPC agendas (F-07.06): flagged NPCs act during world turns.
    { key: "agenda", label: "Acts in world turns", kind: "select", options: ["yes", "no"], dm: true },
    { key: "next_moves", label: "Next moves", kind: "long", dm: true, hint: "One per line, in order. @-mention a place to move them there" },
    { key: "whereabouts", label: "Where they are now", kind: "link", linkTypes: ["location"], dm: true },
    { key: "mood", label: "Mood", kind: "select", options: ["calm", "eager", "desperate", "afraid", "angry", "scheming"], dm: true },
  ],
  location: [{ key: "culture", label: "Culture", kind: "link", linkTypes: ["culture"] }],
};

/** Adds the M6 types and fields to the built-in list. Keeps DM-only fields last. */
export function withWorldbuilding(base: TypeDef[]): TypeDef[] {
  const extended = base.map((t) => {
    const extra = EXTRA_FIELDS[t.key];
    if (!extra) return t;
    const have = new Set(t.fields.map((f) => f.key));
    const add = extra.filter((f) => !have.has(f.key));
    const open = t.fields.filter((f) => !f.dm);
    const dm = t.fields.filter((f) => f.dm);
    return { ...t, fields: [...open, ...add, ...dm] };
  });
  const keys = new Set(extended.map((t) => t.key));
  const inboxAt = extended.findIndex((t) => t.key === "inbox");
  const added = WORLDBUILDING_TYPES.filter((t) => !keys.has(t.key));
  if (inboxAt < 0) return [...extended, ...added];
  return [...extended.slice(0, inboxAt), ...added, ...extended.slice(inboxAt)];
}
