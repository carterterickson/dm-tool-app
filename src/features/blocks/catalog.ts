// Building blocks (switch plan, Stage 2): one reusable piece of a session. Every block has a
// type (what kind of scene), a variant of that type, and a job (what it does for the session).
// Pure data and helpers; the block is stored as a world entity of type "block".

import type { FieldDef } from "@/features/lore/registry";
import { MOODS } from "@/features/worldbuilding/types";
import { SCENE_MAX } from "./scene";
/** A block can hold several handouts (card #451), so its Handout field is longer than a plain text field. */
export const HANDOUTS_MAX = 16_000;

export type BlockQuestion = { key: string; label: string; hint: string };
export type BlockVariant = { key: string; label: string; blurb: string; questions: BlockQuestion[] };
export type BlockType = { key: string; label: string; group: string; blurb: string; badge: string; variants: BlockVariant[] };
export type BlockJob = { key: string; label: string; blurb: string };

const v = (key: string, blurb: string, questions: [string, string, string][]): BlockVariant => ({
  key,
  label: key.charAt(0).toUpperCase() + key.slice(1),
  blurb,
  questions: questions.map(([k, label, hint]) => ({ key: k, label, hint })),
});

/** The 11 block types, in groups. The type list shows them by group, then by name. */
export const BLOCK_TYPES: BlockType[] = [
  {
    key: "fight",
    label: "Fight",
    group: "Action",
    badge: "Fi",
    blurb: "Steel, spells and initiative",
    variants: [
      v("ambush", "Someone strikes first from hiding", [
        ["hidden", "Hidden where", "In the reeds, on the rooftops, under the dock"],
        ["tipoff", "The tip-off", "What a sharp-eyed PC can notice first"],
        ["wants", "What the attackers want", "Loot, a prisoner, to send a message"],
      ]),
      v("hold the line", "Keep the enemy from getting past", [
        ["protect", "What they protect", "A gate, a ritual circle, a wounded friend"],
        ["rounds", "How long they must hold", "Until the bell tolls, 5 rounds, until the boat leaves"],
        ["breach", "If the line breaks", "What the enemy does once they get through"],
      ]),
      v("boss", "One big foe and the room built around them", [
        ["boss", "The boss and their trick", "What makes this foe memorable"],
        ["arena", "The arena", "Features the boss and the party can use"],
        ["turn", "Halfway twist", "What changes when the boss is bloodied"],
      ]),
      v("waves", "Foes keep coming in rounds", [
        ["source", "Where they come from", "A portal, a horn call, the tunnels"],
        ["stop", "How to stop the flow", "Close the portal, kill the horn-blower"],
        ["schedule", "Wave schedule", "Round 1: 4 goblins. Round 3: 2 wolves…"],
      ]),
      v("duel", "One on one, with rules or honor at stake", [
        ["terms", "The terms", "First blood, to the death, until one yields"],
        ["watching", "Who's watching", "And what they do if someone cheats"],
        ["stakes", "Win or lose", "What each side gets"],
      ]),
      v("rescue", "Get someone out alive mid-fight", [
        ["who", "Who needs rescue", "And what state they're in"],
        ["clock", "How long they have", "Rounds until the noose tightens or the tide comes in"],
        ["exit", "The way out", "How the party gets clear once they have them"],
      ]),
    ],
  },
  {
    key: "chase",
    label: "Chase",
    group: "Action",
    badge: "Ch",
    blurb: "Someone runs, someone follows",
    variants: [
      v("pursue", "The party chases someone", [
        ["quarry", "Who they chase and why", "A thief with the map, a fleeing witness"],
        ["obstacles", "Three obstacles on the way", "Market stalls, a drawbridge, a crowd"],
        ["lost", "If the quarry gets away", "Where they go and what the party can still find"],
      ]),
      v("flee", "The party runs for it", [
        ["hunters", "Who hunts them", "And how fast they are"],
        ["refuge", "Where safety is", "A church, the border, the ship"],
        ["caught", "If they're caught", "Capture, a fight, a price to pay"],
      ]),
      v("race", "Get there before a rival does", [
        ["rival", "The rival", "And their advantage"],
        ["shortcut", "A risky shortcut", "Faster but dangerous"],
        ["prize", "The prize", "What the winner gets"],
      ]),
    ],
  },
  {
    key: "heist or sneak",
    label: "Heist or sneak",
    group: "Action",
    badge: "He",
    blurb: "Get in and out unseen",
    variants: [
      v("break-in", "Get inside a guarded place", [
        ["ways", "Ways in", "Front door, sewer, roof, a bribed servant"],
        ["guards", "Guards and alarms", "Who watches and what raises the alarm"],
        ["inside", "What's inside worth the risk", "The target and anything tempting"],
      ]),
      v("infiltrate", "Blend in among the enemy", [
        ["cover", "The cover story", "Who the party pretends to be"],
        ["test", "The test", "The moment their cover is checked"],
        ["blown", "If the cover is blown", "What happens next"],
      ]),
      v("steal", "Take one thing without getting caught", [
        ["target", "The target", "Where it is and what guards it"],
        ["complication", "The complication", "It's fake, it's cursed, someone else is stealing it too"],
        ["fence", "Who wants it", "Buyer, patron, or the rightful owner"],
      ]),
      v("escape", "Get out of somewhere you're held", [
        ["held", "Where they're held", "Cell, ship's hold, a noble's guest room"],
        ["tools", "What they can use", "A loose bar, a sympathetic guard, a smuggled pin"],
        ["route", "The way out", "And who stands at the end of it"],
      ]),
    ],
  },
  {
    key: "talk",
    label: "Talk",
    group: "People",
    badge: "Ta",
    blurb: "Words are the weapon",
    variants: [
      v("bargain", "Two sides trade", [
        ["offer", "What they offer", "Coin, a secret, safe passage"],
        ["price", "What they want in return", "And the most they'll settle for"],
        ["walkaway", "If no deal", "What they do instead"],
      ]),
      v("persuade", "Change someone's mind", [
        ["stance", "Their stance now", "What they believe and why"],
        ["moves", "What moves them", "Proof, flattery, a debt, fear"],
        ["never", "What they'll never accept", "The line that ends the talk"],
      ]),
      v("interrogate", "Get the truth out of someone", [
        ["knows", "What they know", "The truth they're sitting on"],
        ["lies", "The lie they tell first", "Their cover story"],
        ["cracks", "What cracks them", "Proof, a threat to someone they love, a better offer"],
      ]),
      v("con", "Fool someone into believing", [
        ["mark", "The mark", "Who they're fooling and what they want"],
        ["story", "The story", "What the party wants them to believe"],
        ["suspicion", "What makes them suspicious", "And what happens if they see through it"],
      ]),
      v("intrigue", "Many voices, hidden agendas", [
        ["players", "Who's in the room", "Each with one want"],
        ["agenda", "The hidden agenda", "What someone here secretly wants"],
        ["shift", "What shifts the room", "A rumor, a reveal, an insult"],
      ]),
      v("trial", "Argue a case before a judge", [
        ["charge", "The charge", "Who stands accused of what"],
        ["judge", "The judge and the law", "What they value, what the law says"],
        ["evidence", "Key evidence", "For and against"],
      ]),
    ],
  },
  {
    key: "investigate",
    label: "Investigate",
    group: "People",
    badge: "In",
    blurb: "Clues lead to answers",
    variants: [
      v("crime scene", "Read what happened here", [
        ["happened", "What really happened", "The truth, in two lines"],
        ["clues", "Three clues", "Each points to the truth on its own"],
        ["red", "A red herring", "Something that looks like a clue but isn't"],
      ]),
      v("trail", "Follow tracks or a person", [
        ["leads", "Where the trail leads", "And the stops on the way"],
        ["signs", "Signs to follow", "Tracks, witnesses, dropped items"],
        ["cold", "If the trail goes cold", "Another way to pick it up"],
      ]),
      v("research", "Books, archives, sages", [
        ["question", "The question", "What they're trying to learn"],
        ["source", "Where the answer is", "A library, a sage, a forbidden tome"],
        ["cost", "The cost of digging", "Time, a favor, unwanted attention"],
      ]),
      v("whodunit", "Find the culprit among suspects", [
        ["culprit", "The culprit and the motive", "Who did it and why"],
        ["suspects", "Suspects", "One line each, with an alibi"],
        ["proof", "The proof", "What finally gives them away"],
      ]),
    ],
  },
  {
    key: "explore",
    label: "Explore",
    group: "Places",
    badge: "Ex",
    blurb: "A place worth poking at",
    variants: [
      v("dungeon", "Rooms, doors and danger", [
        ["rooms", "Key rooms", "Three to five, one line each"],
        ["inhabitants", "Who lives here", "And what they're doing right now"],
        ["heart", "The heart of it", "The room everything leads to"],
      ]),
      v("ruin", "A fallen place with a past", [
        ["was", "What it was", "And what ended it"],
        ["remains", "What remains", "Sights, survivors, something still working"],
        ["danger", "The danger now", "What lives or lurks here"],
      ]),
      v("town", "Streets, shops and locals", [
        ["mood", "The mood today", "Busy, frightened, celebrating"],
        ["places", "Places to visit", "Three, one line each"],
        ["trouble", "Trouble brewing", "Something that will boil over if ignored"],
      ]),
      v("wonder", "Something strange and beautiful", [
        ["sight", "The sight", "What makes jaws drop"],
        ["rule", "How it works", "Its strange rule"],
        ["gift", "Its gift or danger", "What it gives or takes from those who touch it"],
      ]),
    ],
  },
  {
    key: "travel",
    label: "Travel",
    group: "Places",
    badge: "Tr",
    blurb: "Getting from here to there",
    variants: [
      v("trek", "Overland, day by day", [
        ["route", "The route", "Roads, wilds, how many days"],
        ["landmarks", "Landmarks", "Sights on the way"],
        ["event", "What happens on the road", "An encounter, weather, a stranger"],
      ]),
      v("voyage", "By ship, boat or airship", [
        ["vessel", "The vessel and crew", "Who's aboard"],
        ["weather", "Weather and sea", "Calm, storm, fog"],
        ["aboard", "Trouble aboard", "Stowaway, mutiny, sickness"],
      ]),
      v("crossing", "One dangerous stretch", [
        ["barrier", "The barrier", "A river, a chasm, a border"],
        ["ways", "Ways across", "And what each costs"],
        ["fail", "If it goes wrong", "Lost gear, a fall, separation"],
      ]),
      v("survival", "The land itself is the enemy", [
        ["threat", "The threat", "Cold, thirst, hunger, lost"],
        ["resources", "What they can find", "Shelter, water, help"],
        ["clock", "How long they last", "Days or checks before it gets worse"],
      ]),
    ],
  },
  {
    key: "puzzle",
    label: "Puzzle",
    group: "Challenges",
    badge: "Pz",
    blurb: "Brains, not dice",
    variants: [
      v("riddle", "A question with a clever answer", [
        ["riddle", "The riddle", "Exactly as it's spoken"],
        ["answer", "The answer", "And close answers you'll accept"],
        ["wrong", "A wrong answer costs", "What happens on a miss"],
      ]),
      v("mechanism", "Levers, dials and moving parts", [
        ["looks", "What it looks like", "Describe the device"],
        ["solution", "The solution", "The order or setting that works"],
        ["hint", "Hints in the room", "What points the way"],
      ]),
      v("logic", "Rules to reason through", [
        ["rules", "The rules", "What they know for sure"],
        ["solution", "The solution", "And how to check it"],
        ["bypass", "A way around it", "A check, a sacrifice, brute force"],
      ]),
      v("cipher", "A coded message", [
        ["message", "The hidden message", "What it really says"],
        ["key", "The key", "Where to find it"],
        ["partial", "Partial solve", "What they learn if they only crack part of it"],
      ]),
    ],
  },
  {
    key: "trap or hazard",
    label: "Trap or hazard",
    group: "Challenges",
    badge: "Tp",
    blurb: "Danger built in",
    variants: [
      v("single", "One trap, one trigger", [
        ["trigger", "The trigger", "Pressure plate, tripwire, opening the chest"],
        ["effect", "The effect", "Damage, condition, alarm"],
        ["spot", "How to spot or disarm it", "Checks and DCs"],
      ]),
      v("room", "The whole room is the trap", [
        ["starts", "What starts it", "And how it shows itself"],
        ["changes", "How it changes each round", "Walls close, water rises"],
        ["stop", "How to stop or escape it", "The lever, the exit, the weak point"],
      ]),
      v("natural", "Weather, terrain or nature", [
        ["hazard", "The hazard", "Rockfall, quicksand, lightning"],
        ["warning", "The warning sign", "What tips them off"],
        ["through", "Getting through", "Checks and choices"],
      ]),
      v("countdown", "Something terrible on a timer", [
        ["happens", "What happens at zero", "Collapse, explosion, the ritual completes"],
        ["clock", "The clock", "Rounds or steps, and what moves it"],
        ["stop", "How to stop it", "And what it costs"],
      ]),
    ],
  },
  {
    key: "downtime",
    label: "Downtime",
    group: "Pause and story",
    badge: "Dt",
    blurb: "Between the adventures",
    variants: [
      v("shop", "Buying, selling, haggling", [
        ["keeper", "The shopkeeper", "Name, voice, one quirk"],
        ["special", "Something special for sale", "And its price"],
        ["rumor", "A rumor they share", "The hook hidden in the chat"],
      ]),
      v("carouse", "A night out", [
        ["where", "Where the party is", "Tavern, festival, a noble's ball"],
        ["meet", "Who they meet", "Friend, rival, lover, enemy"],
        ["morning", "The morning after", "What they wake up to"],
      ]),
      v("train or craft", "Learn or make something", [
        ["goal", "What they work toward", "A skill, an item, a spell"],
        ["teacher", "Teacher or materials", "Who or what they need"],
        ["setback", "A setback", "What gets in the way"],
      ]),
      v("festival", "A celebration with the whole town", [
        ["festival", "The festival", "What's celebrated and how"],
        ["contest", "Games and contests", "Something the PCs can join"],
        ["undercurrent", "The undercurrent", "Trouble under the bunting"],
      ]),
    ],
  },
  {
    key: "story moment",
    label: "Story moment",
    group: "Pause and story",
    badge: "St",
    blurb: "A beat that changes things",
    variants: [
      v("reveal", "A truth comes out", [
        ["truth", "The truth", "What's revealed"],
        ["how", "How it comes out", "A letter, a confession, a vision"],
        ["changes", "What it changes", "For the PCs and the world"],
      ]),
      v("loss", "Something or someone is lost", [
        ["lost", "What's lost", "A person, a place, an item"],
        ["why", "Why it happens", "And who's to blame"],
        ["after", "What it sets in motion", "Revenge, grief, a new goal"],
      ]),
      v("reunion", "Someone comes back", [
        ["who", "Who returns", "And how they've changed"],
        ["want", "What they want now", "Help, forgiveness, revenge"],
        ["secret", "What they hide", "The thing they won't say yet"],
      ]),
      v("vision", "A dream, prophecy or omen", [
        ["see", "What they see", "Described for the table"],
        ["means", "What it really means", "Only you know"],
        ["comes", "When it comes true", "And how they'll recognize it"],
      ]),
      v("betrayal", "Someone turns on them", [
        ["traitor", "The traitor", "And their reason"],
        ["signs", "The signs before", "Hints the players could have caught"],
        ["moment", "The moment", "How the betrayal lands"],
      ]),
    ],
  },
];

/** What a block does for the session. A block can be any type with any job. */
export const BLOCK_JOBS: BlockJob[] = [
  { key: "hook", label: "Hook", blurb: "Pulls the party in. Great as a strong start." },
  { key: "obstacle", label: "Obstacle", blurb: "Stands between the party and what they want." },
  { key: "reveal", label: "Reveal", blurb: "The party learns something that matters." },
  { key: "showdown", label: "Showdown", blurb: "The big clash the session builds to." },
  { key: "breather", label: "Breather", blurb: "Rest, bond, shop and plan." },
];

export const BLOCK_TYPE_KEY = "block";

/** Short ids for the type-and-variant pair, e.g. "talk/interrogate". */
export const variantId = (type: string, variant: string) => `${type}/${variant}`;

/** Every variant's question, as its own field key: "talk_interrogate_knows". */
export const questionKey = (type: string, variant: string, q: string) => `${type}_${variant}_${q}`.replace(/[^a-z0-9]+/g, "_");

export function blockType(key: string | undefined): BlockType | undefined {
  return BLOCK_TYPES.find((t) => t.key === key);
}

export function blockVariant(type: string | undefined, variant: string | undefined): BlockVariant | undefined {
  return blockType(type)?.variants.find((x) => x.key === variant);
}

export function blockJob(key: string | undefined): BlockJob | undefined {
  return BLOCK_JOBS.find((j) => j.key === key);
}

/** The type list for the first step: by group in this order, then by name. */
export const BLOCK_GROUPS = ["Action", "People", "Places", "Challenges", "Pause and story"];

export function sortedTypes(query = ""): { group: string; types: BlockType[] }[] {
  const q = query.trim().toLowerCase();
  const hit = (t: BlockType) => !q || t.label.toLowerCase().includes(q) || t.blurb.toLowerCase().includes(q) || t.variants.some((x) => x.key.includes(q));
  return BLOCK_GROUPS.map((group) => ({
    group,
    types: BLOCK_TYPES.filter((t) => t.group === group && hit(t)).sort((a, b) => a.label.localeCompare(b.label)),
  })).filter((g) => g.types.length);
}

/** The shared template every block has, after its variant's own questions. */
export const SHARED_FIELDS: FieldDef[] = [
  { key: "location", label: "Where", kind: "link", linkTypes: ["location", "site", "room", "shop"] },
  { key: "arrival", label: "Arriving", kind: "long", dm: true, hint: "What they notice first: one sight, one sound, one smell" },
  { key: "situation", label: "What's going on", kind: "long", dm: true, hint: "What is already happening, who wants what, what happens if the PCs do nothing" },
  { key: "cast", label: "Who's here", kind: "long", hint: "@mention the NPCs and creatures" },
  { key: "goal", label: "The party's goal", kind: "text", hint: "What they're trying to do here" },
  { key: "tension", label: "Tension", kind: "text", hint: "What makes it hard or urgent: a clock, a rival, a cost" },
  { key: "read_aloud", label: "Read aloud", kind: "long", dm: true, hint: "Boxed text you read to the table" },
  { key: "look_closer", label: "Look closer", kind: "long", dm: true, hint: "One per line: Perception DC 13: what they find" },
  { key: "npc_lines", label: "NPC lines", kind: "long", dm: true, hint: "One per line. @[NPC]: line" },
  { key: "secret", label: "Secret or lore tie", kind: "long", dm: true, hint: "What this block can reveal, and how it ties to your world" },
  { key: "leads", label: "Leads", kind: "long", dm: true, hint: "One per line, 3 ways the table learns where to go next, none forced: an NPC (@[Name]: what they say), Event: what happens, Smell or Sound: what they notice, or Perception 12: what they spot" },
  { key: "stall", label: "If things stall", kind: "long", dm: true, hint: "One per line: something that happens if the players stall or go quiet, and pushes the story on" },
  { key: "outcomes", label: "Outcomes", kind: "long", dm: true, hint: "One per line: if they win, lose or skip it, where it leads next" },
  { key: "handout", label: "Handout or puzzle", kind: "long", dm: true, max: HANDOUTS_MAX, hint: "A note, map, riddle or prop to hand the players" },
  { key: "reward", label: "Rewards", kind: "long", hint: "One per line: On defeated foes / Hidden / Puzzle solved / Clever play: the reward" },
  { key: "foes", label: "Monsters", kind: "long", dm: true, hint: "One group per line: 4 × Goblin Warrior — tactics", onlyFor: ["fight", "chase", "heist or sneak"] },
  // Scene kit (Stage 4): what one "Set the scene" tap in Run applies. Never automatic.
  { key: "scene_music", label: "Music mood", kind: "select", dm: true, options: MOODS, hint: "Plays your sounds saved under this mood" },
  { key: "scene_sound", label: "Ambient sound", kind: "text", dm: true, hint: "A link: YouTube, Tabletop Audio or an audio file" },
  { key: "scene_picture", label: "TV picture or map", kind: "text", dm: true, hint: "A picture link for the TV, or a map page link from this app" },
  // Scene-like blocks (#400): sections, their NPCs and objects, and a top-down map, as JSON. Prep's Sections part edits it.
  { key: "scene", label: "Sections and map", kind: "long", dm: true, hidden: true, max: SCENE_MAX, hint: "The areas the party moves through, what they see in each, and a small map" },
];

/** The scene kit's field keys, in the order Run shows them. */
export const SCENE_KIT_KEYS = ["scene_music", "scene_sound", "scene_picture"] as const;

/** The block entity's fields: type, variant and job, every variant's questions, then the shared template. */
export function blockFields(): FieldDef[] {
  const variants = [...new Set(BLOCK_TYPES.flatMap((t) => t.variants.map((x) => x.key)))];
  const questions: FieldDef[] = BLOCK_TYPES.flatMap((t) =>
    t.variants.flatMap((x) =>
      x.questions.map((q) => ({ key: questionKey(t.key, x.key, q.key), label: q.label, kind: "long" as const, hint: q.hint, dm: true, onlyFor: [variantId(t.key, x.key)] })),
    ),
  );
  return [
    { key: "block_type", label: "Type", kind: "select", options: BLOCK_TYPES.map((t) => t.key) },
    { key: "variant", label: "Variant", kind: "select", options: variants },
    { key: "job", label: "Job", kind: "select", options: BLOCK_JOBS.map((j) => j.key) },
    ...questions,
    ...SHARED_FIELDS,
  ];
}

/** Whether a field with `onlyFor` belongs on a block with this type and variant. */
export function fieldApplies(f: Pick<FieldDef, "onlyFor">, values: Record<string, string | undefined>): boolean {
  if (!f.onlyFor?.length) return true;
  const type = values.block_type ?? "";
  const id = variantId(type, values.variant ?? "");
  return f.onlyFor.some((o) => o === type || o === id);
}

/** A block as the shelf lists it. */
export type BlockCard = {
  id: string;
  name: string;
  summary: string;
  type: string;
  variant: string;
  job: string;
  /** "world" = saved in this world; "starter" = the built-in library; "session" = an old scene or encounter. */
  source: "world" | "starter" | "session";
  href?: string;
  credit?: string;
};

/** A world block on the prep page: its card plus every field, DM-only ones included. */
export type PrepBlock = BlockCard & { fields: Record<string, string> };

/** Shelf filter: by type and by job. A block shows under its type and under its job. */
export function filterBlocks<T extends Pick<BlockCard, "type" | "job" | "name" | "summary">>(list: T[], f: { type?: string; job?: string; q?: string }): T[] {
  const q = (f.q ?? "").trim().toLowerCase();
  return list.filter((b) => (!f.type || b.type === f.type) && (!f.job || b.job === f.job) && (!q || b.name.toLowerCase().includes(q) || b.summary.toLowerCase().includes(q)));
}

/** Old scenes map to a block type by their kind; encounters are fights. */
export function typeForScene(kind: string | undefined): string {
  return ({ social: "talk", combat: "fight", exploration: "explore", puzzle: "puzzle", travel: "travel" } as Record<string, string>)[kind ?? ""] ?? "story moment";
}

export const MIN_ANSWERS = 2;

/** Why a block can't be saved yet, or "" when it has enough to run from. */
export function blockMissing(name: string, answered: number): string {
  const need = Math.max(0, MIN_ANSWERS - answered);
  const parts = [!name.trim() ? "a name" : "", need ? `${need} more ${need === 1 ? "answer" : "answers"}` : ""].filter(Boolean);
  return parts.length ? `Add ${parts.join(" and ")} to save.` : "";
}
