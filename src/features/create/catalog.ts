// Everything the DM can add, grouped for the Add picker. Pure, so it is unit-tested.
// Lore and story types come from the registry, so a new type shows up here on its own
// (in "Notes & ideas" until it is given a group and a blurb).

import { TYPES } from "@/features/lore/registry";

export type Tone = "people" | "place" | "group" | "thing" | "monster" | "divine" | "story";

export type AddKind = {
  key: string;
  label: string;
  badge: string;
  blurb: string;
  /** Extra words people search with: "monster" finds Creature. */
  words?: string;
  tone: Tone;
  /** Lore and story types use the guided flow; the rest open their own page. */
  entity: boolean;
  /** Off the menu (made from a parent page), but search finds it. */
  more?: boolean;
};

export type AddGroup = { key: string; label: string; tone: Tone; kinds: AddKind[] };

type Slot = { key: string; blurb: string; words?: string; label?: string; badge?: string };

/** Things that aren't lore entries: each opens the page that makes it. */
const OTHER: Record<string, { label: string; badge: string }> = {
  session: { label: "Session", badge: "Se" },
  map: { label: "Map", badge: "M" },
  image: { label: "Image", badge: "Im" },
  handout: { label: "Handout", badge: "H" },
  hb_monster: { label: "Homebrew monster", badge: "HM" },
  hb_spell: { label: "Homebrew spell", badge: "HS" },
  hb_item: { label: "Homebrew magic item", badge: "HI" },
  homebrew: { label: "Homebrew", badge: "Hb" },
};

/**
 * The Add menu (first-time review, choice 9 A, Dec 10): 40 kinds in 8 groups. Kinds you make from
 * their parent page (Room from a Site, Clue from a Secret, the three Homebrew kinds behind one
 * "Homebrew"...) are `more`: off the menu, but search still finds them.
 */
const LAYOUT: { key: string; label: string; tone: Tone; slots: Slot[]; more?: Slot[] }[] = [
  {
    key: "people",
    label: "People",
    tone: "people",
    slots: [
      { key: "npc", blurb: "Someone the party can talk to", words: "person character villain merchant" },
      { key: "pc", label: "Player character", blurb: "A player's hero, with stats and hooks", words: "party player" },
      { key: "creature", blurb: "A beast or monster that lives in your world", words: "monster beast" },
      { key: "culture", blurb: "A people: customs, looks and names", words: "race people species" },
      { key: "language", blurb: "How it sounds, plus a name list", words: "tongue names" },
    ],
    more: [{ key: "downtime", blurb: "What a PC did between sessions", words: "rest" }, { key: "moment", blurb: "An emotional moment for a PC", words: "spotlight" }],
  },
  {
    key: "places",
    label: "Places",
    tone: "place",
    slots: [
      { key: "location", label: "Place", blurb: "A town, landmark or region", words: "town city village region location" },
      { key: "site", blurb: "A dungeon or lair you'll fill with rooms", words: "dungeon lair cave ruin" },
      { key: "shop", blurb: "Someone who sells things, with stock", words: "store merchant market" },
      { key: "map", blurb: "Upload a battle or world map", words: "battle grid image" },
    ],
    more: [{ key: "room", blurb: "One room inside a site", words: "dungeon chamber" }],
  },
  // Factions with the gods and planes they serve (choice 9 A).
  {
    key: "groups",
    label: "Factions & gods",
    tone: "group",
    slots: [
      { key: "faction", blurb: "A group with goals and a next move", words: "guild organization gang" },
      { key: "church", blurb: "Who worships, and what's rotten inside", words: "religion cult temple" },
      { key: "deity", blurb: "A god and what they stand for", words: "god goddess religion" },
      { key: "plane", blurb: "Another realm of existence", words: "realm dimension" },
    ],
  },
  {
    key: "story",
    label: "Story",
    tone: "story",
    slots: [
      { key: "thread", blurb: "An open question the party cares about", words: "plot hook quest" },
      { key: "secret", blurb: "A truth the players could learn", words: "reveal twist" },
      { key: "rumor", blurb: "What locals are saying", words: "gossip" },
      { key: "foreshadow", blurb: "A hint you plant now and pay off later", words: "foreshadowing setup" },
      { key: "arc", blurb: "A storyline over several sessions", words: "plot campaign" },
      { key: "situation", blurb: "A conflict brewing without the party", words: "conflict" },
      { key: "front", blurb: "A threat that advances on its own", words: "threat villain doom" },
    ],
    more: [
      { key: "clue", blurb: "Something that points to a secret", words: "hint evidence mystery" },
      { key: "beat", blurb: "One step in an arc", words: "plot" },
      { key: "conclusion", blurb: "What the players must figure out", words: "mystery deduction" },
      { key: "clock", blurb: "A countdown with segments", words: "timer progress" },
      { key: "event", blurb: "Something that happened offscreen", words: "news history" },
      { key: "consequence", blurb: "Fallout from what the party did", words: "fallout result" },
      { key: "contradiction", blurb: "Two facts that clash, to sort out", words: "continuity conflict" },
    ],
  },
  {
    key: "table",
    label: "Session prep",
    tone: "monster",
    slots: [
      { key: "session", blurb: "Plan the next game night", words: "prep game night" },
      { key: "scene", blurb: "Something that could happen at the table", words: "prep" },
      { key: "encounter", blurb: "A fight, with foes and tactics", words: "combat fight battle" },
      { key: "puzzle", blurb: "A riddle or lock with a solution", words: "riddle" },
      { key: "trap", blurb: "Trigger, effect, and how to spot it", words: "hazard" },
      { key: "journey", blurb: "Travel from A to B, with checks", words: "travel" },
    ],
    more: [{ key: "renown", blurb: "How a group sees the party", words: "reputation standing" }],
  },
  {
    key: "things",
    label: "Props",
    tone: "thing",
    slots: [
      { key: "item", blurb: "A notable object in your world", words: "artifact weapon object treasure" },
      { key: "handout", blurb: "A letter or poster to show players", words: "letter note prop" },
      { key: "random_table", blurb: "Roll for names, weather or events", words: "random roll generator" },
      { key: "mood", label: "Sound", blurb: "Music or ambience for a scene", words: "music audio ambience" },
      { key: "image", blurb: "Upload a picture for anything", words: "art portrait picture asset" },
    ],
    more: [
      { key: "loot", blurb: "What the party just got", words: "treasure reward gold" },
      { key: "treasure_table", blurb: "Roll for loot by tier", words: "treasure random" },
    ],
  },
  {
    key: "rules",
    label: "Rules",
    tone: "divine",
    slots: [
      { key: "world_rule", blurb: "A law of the world: magic, gods, death, travel", words: "law canon truth setting" },
      { key: "house_rule", blurb: "A rule you play differently", words: "rule homebrew" },
      { key: "magic", blurb: "How magic works and what it costs", words: "magic system" },
      { key: "calendar", blurb: "Months, moons and holidays", words: "date time" },
      { key: "homebrew", blurb: "Your own monster, spell or magic item", words: "stat block custom monster spell magic item" },
    ],
    more: [
      { key: "setting", blurb: "Tech level, travel, currency and laws", words: "world setting" },
      { key: "hb_monster", blurb: "Your own stat block, from scratch or a copy", words: "stat block creature custom" },
      { key: "hb_spell", blurb: "Your own spell with level and school", words: "spell magic custom" },
      { key: "hb_item", blurb: "Your own magic item with rules", words: "magic item custom" },
    ],
  },
  {
    key: "notes",
    label: "Notes",
    tone: "story",
    slots: [
      { key: "inbox", label: "Quick idea", blurb: "Jot it now, sort it later", words: "idea inbox capture" },
      { key: "lore", blurb: "Anything that doesn't fit a type", words: "note" },
      { key: "block", blurb: "A reusable piece of a session", words: "block hook scene" },
      { key: "campaign_guide", blurb: "The pitch and table rules for players", words: "safety pitch session zero" },
    ],
  },
];

const ENTITY = new Map(TYPES.map((t) => [t.key, t]));

export const ADD_GROUPS: AddGroup[] = (() => {
  const placed = new Set<string>();
  const kind = (g: (typeof LAYOUT)[number], more: boolean) => (s: Slot): AddKind[] => {
    const t = ENTITY.get(s.key);
    const o = OTHER[s.key];
    if (!t && !o) return [];
    placed.add(s.key);
    return [{ key: s.key, label: s.label ?? t?.label ?? o!.label, badge: s.badge ?? o?.badge ?? t!.badge, blurb: s.blurb, words: s.words, tone: g.tone, entity: Boolean(t), ...(more ? { more: true } : {}) }];
  };
  const groups = LAYOUT.map((g) => ({ key: g.key, label: g.label, tone: g.tone, kinds: [...g.slots.flatMap(kind(g, false)), ...(g.more ?? []).flatMap(kind(g, true))] }));
  // Any registry type without a slot is still found by search, so nothing addable is lost.
  const notes = groups.find((g) => g.key === "notes")!;
  for (const t of TYPES) if (!placed.has(t.key)) notes.kinds.push({ key: t.key, label: t.label, badge: t.badge, blurb: t.summaryHint, tone: "story", entity: true, more: true });
  return groups;
})();

/** A group's kinds on the menu (the rest are search-only). */
export const menuKinds = (g: AddGroup) => g.kinds.filter((k) => !k.more);

export const ADD_KINDS: AddKind[] = ADD_GROUPS.flatMap((g) => g.kinds);

/** Groups with only the kinds matching every word of the query. */
export function filterGroups(q: string, groups: AddGroup[] = ADD_GROUPS): AddGroup[] {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return groups;
  return groups
    .map((g) => ({ ...g, kinds: g.kinds.filter((k) => words.every((w) => `${k.label} ${k.blurb} ${k.words ?? ""} ${g.label}`.toLowerCase().includes(w))) }))
    .filter((g) => g.kinds.length);
}

export type AddContext = { worldId: string; campaignId?: string; name?: string; summary?: string; links?: string[] };

/** Where picking a kind goes. Lore and story types open the guided flow. */
export function addHref(key: string, ctx: AddContext): string {
  const w = `/w/${ctx.worldId}`;
  const c = ctx.campaignId;
  const q = new URLSearchParams();
  if (key === "inbox") return `${w}/inbox`;
  if (ENTITY.has(key)) {
    q.set("type", key);
    if (ctx.name?.trim()) q.set("name", ctx.name.trim());
    if (ctx.summary?.trim()) q.set("summary", ctx.summary.trim());
    if (ctx.links?.length) q.set("links", ctx.links.join(","));
    if (c) q.set("campaign", c);
    return `${w}/lore/new?${q}`;
  }
  switch (key) {
    case "session":
      return c ? `${w}/c/${c}` : w;
    case "map":
      return `${w}/maps`;
    case "image":
      return `${w}/assets`;
    case "handout":
      return `${w}/handouts`;
    case "hb_monster":
      return "/library/monsters?tab=build";
    case "hb_spell":
      return "/library/monsters?tab=spell";
    case "hb_item":
      return "/library/monsters?tab=item";
    case "homebrew":
      return "/library/monsters";
  }
  return `${w}/lore/new`;
}

/** The 8 group buttons, in menu order. */
export const GROUP_ORDER: string[] = LAYOUT.map((g) => g.key);

/** Words that point to a kind when the DM describes the thing instead of naming its type. */
const HINTS: Record<string, string[]> = {
  npc: ["captain", "smuggler", "merchant", "guard", "noble", "priest", "priestess", "king", "queen", "lord", "lady", "baron", "innkeeper", "bartender", "barkeep", "thief", "assassin", "wizard", "witch", "sage", "scholar", "blacksmith", "sailor", "pirate", "knight", "soldier", "mayor", "spy", "old", "man", "woman", "kid", "child", "boy", "girl", "who", "he", "she", "they", "named", "owes", "brother", "sister", "mother", "father", "son", "daughter", "widow", "hermit", "bard", "farmer", "fisherman"],
  location: ["town", "city", "village", "tavern", "inn", "temple", "tower", "castle", "keep", "harbor", "port", "forest", "swamp", "mountain", "island", "market", "street", "district", "bridge", "road", "valley", "lake", "river", "ruins", "fort", "manor", "where"],
  site: ["dungeon", "lair", "cave", "caves", "crypt", "tomb", "catacombs", "mine", "sewer", "sewers"],
  faction: ["guild", "gang", "order", "cult", "company", "society", "army", "crew", "clan", "house", "council", "brotherhood", "syndicate", "network"],
  item: ["sword", "ring", "amulet", "dagger", "staff", "wand", "cloak", "armor", "shield", "book", "tome", "key", "crown", "gem", "relic", "artifact", "potion", "bow", "axe", "helm", "boots", "mirror", "orb", "map"],
  creature: ["monster", "beast", "dragon", "wolf", "wolves", "spider", "undead", "zombie", "ghoul", "ghost", "demon", "devil", "troll", "ogre", "goblin", "kobold", "elemental", "worm", "serpent", "hag"],
  deity: ["god", "goddess", "deity", "divine", "pantheon"],
  church: ["church", "worship", "worshippers", "faith", "religion", "clergy", "monastery"],
  secret: ["secretly", "secret", "truth", "really", "actually", "hidden", "nobody", "knows"],
  rumor: ["rumor", "rumour", "gossip", "heard", "say", "whisper", "whispers"],
  thread: ["mystery", "missing", "disappeared", "quest", "find", "why", "stolen"],
  scene: ["scene", "ambush", "chase", "heist", "party", "feast", "festival", "duel", "meeting", "negotiation", "auction", "trial"],
  encounter: ["fight", "battle", "combat", "attack", "attacks", "skirmish"],
  puzzle: ["riddle", "puzzle", "lock", "cipher", "code"],
  trap: ["trap", "pit", "tripwire", "needle"],
  event: ["happened", "war", "plague", "fire", "flood", "coup", "earthquake", "storm"],
  house_rule: ["rule", "houserule", "ruling"],
  magic: ["magic", "spellcasting", "arcane", "mana"],
  culture: ["people", "culture", "tribe", "race", "folk"],
  language: ["language", "tongue", "dialect"],
  shop: ["shop", "store", "sells", "selling", "vendor", "stall"],
  loot: ["loot", "treasure", "gold", "reward"],
  handout: ["letter", "note", "poster", "handout", "message", "wanted"],
  hb_spell: ["spell", "cantrip"],
  plane: ["plane", "realm", "dimension", "afterlife", "feywild"],
  clock: ["countdown", "deadline", "before", "until"],
};

const STOP = new Set(["a", "an", "the", "of", "and", "or", "to", "in", "on", "at", "for", "with", "from", "is", "are", "that", "this", "my", "his", "her", "their", "its", "by", "as", "but", "into"]);

/**
 * What text in the search box means once it matches no type: a short phrase is a name
 * ("Brine Witch"), a sentence is a description ("a smuggler who owes Brann money").
 */
export function textRole(q: string): "name" | "summary" {
  const words = q.trim().split(/\s+/).filter(Boolean);
  if (words.length >= 5) return "summary";
  return words.some((w) => /^(who|that|which|where|with|a|an|the|is|are|of)$/i.test(w)) ? "summary" : "name";
}

/**
 * "Describe it": the kinds a sentence most likely means, best first. Pure keyword scoring, so
 * it costs nothing and works with AI off. Falls back to NPC, Place and Lore note.
 */
export function guessKinds(q: string, max = 3): AddKind[] {
  const words = q.toLowerCase().replace(/[^\p{L}\p{N}\s'-]/gu, " ").split(/\s+/).filter((w) => w && !STOP.has(w));
  const score = new Map<string, number>();
  const bump = (k: string, n: number) => score.set(k, (score.get(k) ?? 0) + n);
  for (const w of words) {
    const stem = w.replace(/'s$/, "");
    for (const [k, list] of Object.entries(HINTS)) if (list.includes(stem) || list.includes(stem.replace(/s$/, ""))) bump(k, 2);
    for (const k of ADD_KINDS) if (stem.length > 3 && (k.label.toLowerCase() === stem || (k.words ?? "").split(" ").includes(stem))) bump(k.key, 3);
  }
  const ranked = [...score.entries()].sort((a, b) => b[1] - a[1]).map(([k]) => ADD_KINDS.find((x) => x.key === k)).filter(Boolean) as AddKind[];
  for (const k of ["npc", "location", "lore"]) if (!ranked.some((r) => r.key === k)) ranked.push(ADD_KINDS.find((x) => x.key === k)!);
  return ranked.slice(0, max);
}

/** Lore entries a description mentions by name ("owes Brann money" → Brann). */
export function mentionedEntries<T extends { id: string; name: string; type?: string; aliases?: string[] }>(q: string, index: T[], max = 4): T[] {
  const text = ` ${q.toLowerCase().replace(/[^\p{L}\p{N}\s'-]/gu, " ")} `;
  const hit = (n: string) => n.length >= 3 && text.includes(` ${n.toLowerCase()} `);
  const titles = new Set(["captain", "lord", "lady", "sir", "dame", "king", "queen", "prince", "princess", "old", "the", "mother", "father", "brother", "sister", "master", "mistress", "doctor", "saint"]);
  const first = (n: string) => {
    const w = n.split(/\s+/)[0] ?? "";
    return titles.has(w.toLowerCase()) ? "" : w;
  };
  return index
    // A first name alone counts for people ("Brann" for Brann Ironhand), not for other entries.
    .filter((e) => hit(e.name) || (["npc", "pc", "deity"].includes(e.type ?? "npc") && hit(first(e.name))) || (e.aliases ?? []).some(hit))
    .slice(0, max);
}

/** "a" or "an" before a kind's label: "an NPC", "a Place". */
export function article(label: string) {
  return /^([AEIOU]|NPC|HB)/i.test(label) ? "an" : "a";
}
