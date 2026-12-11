// Sample data for the M5 player portal previews (no database).
import type { DisplayScene } from "@/features/display/protocol";
import type { Feature } from "@/features/maps/world";
import type { HandoutView, SheetView } from "@/features/players/data";
import type { RecapView } from "@/features/players/table-views";
import type { PlayersAdminData } from "@/features/players/players-admin";
import type { RosterRow, WikiRow } from "@/lib/supabase/types-players";
import type { Proposal } from "@/features/proposals/proposals";
import { C } from "../m1/sample";

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
export const campaign = { id: C, name: "Salt and Ash", worldName: "The Shattered Coast" };
export const ANA = "00000000-0000-4000-8000-00000000a001";
const BO = "00000000-0000-4000-8000-00000000a002";
const SAM = "00000000-0000-4000-8000-00000000a003";

const w = (n: number, name: string, type: string, extra: Partial<WikiRow> = {}): WikiRow => ({
  id: id(n), type, name, summary: "", aliases: [], tags: [], status: "", body: {}, fields: {},
  parent_id: null, campaign_id: null, tier: "full", updated_at: "2026-11-10T20:00:00Z", revealed_at: null, ...extra,
});

export const rows: WikiRow[] = [
  w(10, "Ysolde Varn", "npc", {
    summary: "Harbormaster of Duskport.", aliases: ["The Grey Lady"], status: "alive", parent_id: id(20),
    fields: { role: "Harbormaster", voice: "Clipped and formal; taps her signet ring" },
    body: { md: `Runs the harbor office above @[The Drowned Eel](${id(21)}). Paid @[Captain Marrow](${id(12)}) for something.\n\n> Grey coat, salt-white hair, ink on every finger.` },
    revealed_at: "2026-11-29T21:00:00Z", updated_at: "2026-11-29T21:00:00Z",
  }),
  w(11, "Brann Kettle", "npc", { summary: "Innkeeper of the Drowned Eel, hears everything", tier: "partial", revealed_at: "2026-11-29T21:00:00Z" }),
  w(13, "The hooded stranger", "npc", { tier: "name", revealed_at: "2026-11-29T22:00:00Z" }),
  w(20, "Duskport", "location", { summary: "Fog-bound harbor town on stilts", body: { md: "Bells ring when the fog rolls in. Nobody swims here." } }),
  w(21, "The Drowned Eel", "location", { summary: "Low-ceilinged tavern over the water", parent_id: id(20) }),
  w(22, "Saltmarsh Mill", "location", { summary: "Burned-out tide mill on the marsh edge", status: "ruined", updated_at: "2026-11-29T21:30:00Z" }),
  w(30, "The Tide Guild", "faction", { summary: "Dockworkers' guild. Everyone pays them something." }),
  w(40, "Lantern of Low Tide", "item", { summary: "A brass lantern that shows drowned things", revealed_at: "2026-11-29T22:10:00Z" }),
  w(50, "Rook", "pc", { summary: "Human fighter 3", campaign_id: C }),
  w(51, "Mira", "pc", { summary: "Tiefling warlock 3", campaign_id: C }),
  w(52, "Tamsin", "pc", { summary: "Halfling rogue 3", campaign_id: C }),
  w(60, "Who burned the mill?", "thread", { status: "hot", summary: "Ysolde will pay to find out.", campaign_id: C }),
  w(61, "The missing tax ledger", "thread", { status: "open", campaign_id: C }),
  w(63, "Rescue Brann from the fire", "thread", { status: "resolved", campaign_id: C }),
  w(80, "Scorched ledger page in the mill ashes", "clue", { status: "found", campaign_id: C }),
];

export const since = "2026-11-25T00:00:00Z";
export const nudges = [{ id: "n1", text: "Your character recognizes the symbol on the stranger's ring: the Tide Guild's old crest.", created_at: "2026-12-05T20:40:00Z", seen_at: null }];

export const sheet: SheetView = {
  entityId: id(51), name: "Mira", privacy: "party", summary: "Tiefling warlock 3", portrait_url: "", ddb_url: "https://www.dndbeyond.com/characters/000000",
  backstory: "Grew up on the Duskport docks. Made a deal with something under the bay to save her sister.",
  stats: { class: "Warlock", level: "3", species: "Tiefling", ac: "13", hp_max: "21", speed: "30", init: "+2", passive: "11", saves: "Wis +4, Cha +5", slots: { "2": "2" } },
  want: "Find out what her patron wants with the Lantern.", fear: "Deep water", voice: "Soft, slow; never says her patron's name",
  features: "Eldritch Blast: 1d10 force beam, 120 ft\nPact of the Tome: extra cantrips from any class\nFiendish Vigor: cast False Life at will",
  spells: ["Eldritch Blast", "Hex", "Misty Step", "Armor of Agathys"],
  dnd5e: {
    v: 1, species: "tiefling", sub: "fiendish-legacy-infernal", size: "Medium", cls: "warlock", level: 3, subclass: "fiend-patron", background: "sage", alignment: "Chaotic good",
    scores: { str: 8, dex: 14, con: 14, int: 12, wis: 10, cha: 17 },
    skills: { Deception: 1, Intimidation: 1 },
    set: {}, armor: "Leather Armor", shield: false, hp: 19, temp: 0, hitDiceUsed: 1, death: { ok: 0, fail: 0 }, inspiration: true, exhaustion: 0, conditions: [],
    attacks: [
      { name: "Eldritch Blast", ability: "spell", prof: true, dice: "1d10", type: "force", range: "120 ft", notes: "Agonizing Blast: + CHA to damage" },
      { name: "Dagger", ability: "dex", prof: true, dice: "1d4", type: "piercing", range: "5 · thrown 20/60 ft", notes: "Finesse, Light, Thrown" },
    ],
    spells: [
      { name: "Eldritch Blast", level: 0, source: "Warlock" }, { name: "Mage Hand", level: 0, source: "Sage feat" }, { name: "Light", level: 0, source: "Sage feat" },
      { name: "Hex", level: 1, source: "Warlock" }, { name: "Armor of Agathys", level: 1, source: "Warlock" }, { name: "Find Familiar", level: 1, source: "Sage feat" },
      { name: "Misty Step", level: 2, source: "Warlock" }, { name: "Hold Person", level: 2, source: "Warlock" },
    ],
    slotsUsed: [0, 1],
    feats: [], extraFeatures: [{ name: "My invocations", text: "Agonizing Blast, Pact of the Tome, Fiendish Vigor." }],
    languages: "Common, Infernal, Elvish", otherProfs: "",
    gear: [{ name: "Leather armor", qty: 1, note: "worn" }, { name: "Dagger", qty: 2, note: "" }, { name: "Arcane focus (orb)", qty: 1, note: "" }, { name: "Book of Shadows", qty: 1, note: "Pact of the Tome" }, { name: "Strange brass key", qty: 1, note: "from the mill" }],
    coins: { cp: 8, sp: 4, ep: 0, gp: 12, pp: 0 }, attuned: [],
  },
};
export const spells = [
  { name: "Eldritch Blast", level: 0, line: "A beam of crackling energy streaks toward a creature within range." },
  { name: "Hex", level: 1, line: "You place a curse on a creature that you can see within range." },
  { name: "Misty Step", level: 2, line: "Briefly surrounded by silvery mist, you teleport up to 30 feet." },
  { name: "Armor of Agathys", level: 1, line: "Protective magical frost surrounds you." },
];

export const roster: RosterRow[] = [
  { user_id: ANA, display_name: "Jo", role: "player", pcs: [{ id: id(51), name: "Mira" }], joined_at: "2026-11-01T00:00:00Z" },
  { user_id: BO, display_name: "Alex", role: "player", pcs: [{ id: id(52), name: "Tamsin" }], joined_at: "2026-11-01T00:00:00Z" },
  { user_id: SAM, display_name: "Sam", role: "player", pcs: [], joined_at: "2026-11-02T00:00:00Z" },
];

export const journal = [
  { id: "j1", user_id: ANA, title: "The mill", body: "Brann nearly died. Ysolde didn't even flinch when we told her. **Something's off.**", privacy: "dm" as const, created_at: "2026-11-29T23:00:00Z" },
  { id: "j2", user_id: BO, title: "Loot split", body: "Tamsin owes Rook 5 gp. Don't let him forget.", privacy: "party" as const, created_at: "2026-11-29T23:10:00Z" },
];

export const party = { inventory: "- 112 gp, 14 sp\n- 50 ft of rope\n- Strange brass key (from the mill)", notes: "Ysolde pays 200 gp if we find the arsonist.\nDon't trust the Tide Guild." };

export const admin: PlayersAdminData = {
  now: Date.parse("2026-12-02T18:00:00Z"),
  invites: [
    { id: "i1", token: "3f9c2a7e5b0d4c1e8a6f2b9d7c3e1a05f4b8d2c6e0a9f7b3d1c5e8a2f6b0d4c9", label: "Thursday group", expires_at: "2026-12-16T00:00:00Z", max_uses: 6, uses: 3, revoked_at: null }, // gitleaks:allow (made-up sample token)
    { id: "i2", token: "x", label: "Old link", expires_at: "2026-11-20T00:00:00Z", max_uses: null, uses: 1, revoked_at: null },
  ],
  people: roster,
  pcs: [
    { id: id(50), name: "Rook", summary: "Human fighter 3", status: "active" },
    { id: id(51), name: "Mira", summary: "Tiefling warlock 3", status: "active" },
    { id: id(52), name: "Tamsin", summary: "Halfling rogue 3", status: "absent" },
  ],
  links: [{ entity_id: id(51), user_id: ANA }, { entity_id: id(52), user_id: BO }],
  dmNotes: [{ user_id: BO, note: "Give Alex one clear choice at a time; they light up with puzzles." }],
  nudges: [{ id: "n1", user_id: ANA, text: "Your character recognizes this symbol.", created_at: "2026-11-29T21:00:00Z", seen_at: "2026-11-29T21:01:00Z" }],
  syncStats: true,
  journals: journal,
  reveal: [
    { id: id(10), name: "Ysolde Varn", type: "npc", visibility: "party", tier: "full" },
    { id: id(11), name: "Brann Kettle", type: "npc", visibility: "party", tier: "partial" },
    { id: id(12), name: "Captain Marrow", type: "npc", visibility: "dm", tier: "hidden" },
    { id: id(13), name: "The hooded stranger", type: "npc", visibility: "dm", tier: "name" },
    { id: id(20), name: "Duskport", type: "location", visibility: "party", tier: "full" },
    { id: id(30), name: "The Tide Guild", type: "faction", visibility: "party", tier: "full" },
  ],
};

// ---- Live table (F-10.09), recaps and handouts ------------------------------------------

const MAP_W = 1400;
const MAP_H = 980;
/** Stand-in for a pre-fogged frame: a stone room with the unexplored half blacked out. */
export const frameUrl = `data:image/svg+xml;utf8,${encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" width="${MAP_W}" height="${MAP_H}"><defs><pattern id="g" width="70" height="70" patternUnits="userSpaceOnUse"><rect width="70" height="70" fill="#6b6257"/><path d="M70 0H0V70" fill="none" stroke="#3f3a33" stroke-width="2"/></pattern></defs><rect width="100%" height="100%" fill="url(#g)"/><rect x="140" y="140" width="560" height="420" fill="none" stroke="#2a2621" stroke-width="28"/><rect x="420" y="560" width="140" height="280" fill="#7a6a50"/><circle cx="560" cy="330" r="60" fill="#3b6e8f" opacity=".7"/><rect x="840" y="0" width="560" height="${MAP_H}" fill="#000"/><rect x="0" y="770" width="840" height="210" fill="#000"/></svg>`,
)}`;

export const mapScene: DisplayScene = {
  mode: "map",
  mapId: "m1",
  frame: 3,
  width: MAP_W,
  height: MAP_H,
  grid: { type: "square", size: 70, offsetX: 0, offsetY: 0, feet: 5 },
  tokens: [
    { id: "t1", name: "Mira", x: 315, y: 245, cells: 1, color: "#7c3aed", active: true },
    { id: "t2", name: "Rook", x: 385, y: 315, cells: 1, color: "#2563eb" },
    { id: "t3", name: "Tamsin", x: 245, y: 385, cells: 1, color: "#059669", band: "bloodied" },
    { id: "t4", name: "Drowned one", x: 595, y: 455, cells: 1, color: "#b91c1c" },
    { id: "t5", name: "Ogre", x: 665, y: 245, cells: 2, color: "#991b1b", band: "bloodied" },
  ],
};

export const orderScene: DisplayScene = {
  mode: "initiative",
  round: 2,
  rows: [
    { name: "Mira", side: "pc", active: true, band: "healthy" },
    { name: "Ogre", side: "foe", active: false, band: "bloodied" },
    { name: "Rook", side: "pc", active: false, band: "healthy" },
    { name: "Drowned one", side: "foe", active: false, band: "healthy" },
    { name: "Tamsin", side: "pc", active: false, band: "bloodied" },
    { name: "Bandit", side: "foe", active: false, band: "down" },
  ],
};

export const recaps: RecapView[] = [
  {
    number: 5,
    title: "Smoke over the mill",
    playDate: "2026-11-28",
    recap: `**Where we were.** The party took @[Ysolde Varn](${id(10)})'s offer and headed for @[Saltmarsh Mill](${id(22)}).\n\n**What happened.** They pulled @[Brann Kettle](${id(11)}) from the fire. @[Captain Marrow](${id(12)}) was seen rowing away. _Add one more thing_\n\n**Where we are now.** Mira holds a scorched ledger page with the Tide Guild's crest.`,
  },
  {
    number: 4,
    title: "Fog on the water",
    playDate: "2026-11-21",
    recap: `**Where we were.** The party sailed into @[Duskport](${id(20)}).\n\n**What happened.** They met @[Ysolde Varn](${id(10)}). Mira's patron spoke through the harbor bell.\n\n**Where we are now.** They rest at @[The Drowned Eel](${id(21)}).`,
  },
];

const poster = `data:image/svg+xml;utf8,${encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="300"><rect width="400" height="300" fill="#e8dcc0"/><text x="200" y="80" font-family="serif" font-size="44" text-anchor="middle" fill="#3b2f20">WANTED</text><rect x="150" y="105" width="100" height="110" fill="#b9a67f"/><text x="200" y="260" font-family="serif" font-size="22" text-anchor="middle" fill="#3b2f20">The Mill Arsonist · 200 gp</text></svg>`,
)}`;
const letter = `data:image/svg+xml;utf8,${encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="300"><rect width="400" height="300" fill="#f3ead8"/>${[60, 95, 130, 165, 200].map((y) => `<path d="M40 ${y}H${y === 200 ? 220 : 360}" stroke="#5b4a35" stroke-width="3"/>`).join("")}<circle cx="320" cy="240" r="26" fill="#8b1e1e"/></svg>`,
)}`;
export const handouts: HandoutView[] = [
  { id: "h2", name: "Sealed letter", kind: "image", caption: "Slipped under your door at the Eel.", justForMe: true, revealedAt: "2026-11-29T22:00:00Z", url: letter, thumbUrl: letter },
  { id: "h1", name: "Wanted poster", kind: "image", caption: "Nailed up in the harbor square.", justForMe: false, revealedAt: "2026-11-28T21:00:00Z", url: poster, thumbUrl: poster },
  { id: "h3", name: "Tide Guild charter", kind: "pdf", caption: "", justForMe: false, revealedAt: "2026-11-21T21:00:00Z", url: "#", thumbUrl: null },
];

export const handoutAdmin = {
  assets: [
    { id: id(901), name: "Wanted poster", kind: "image" },
    { id: id(902), name: "Sealed letter", kind: "image" },
    { id: id(903), name: "Tide Guild charter", kind: "pdf" },
  ],
  reveals: [
    { id: "r1", asset_id: id(902), user_id: ANA, caption: "Slipped under your door", revealed_at: "2026-11-29T22:00:00Z" },
    { id: "r2", asset_id: id(901), user_id: null, caption: "Nailed up in the harbor square", revealed_at: "2026-11-28T21:00:00Z" },
  ],
};

// Lore pitches and the approval inbox (F-10.04, F-06.05).
const prop = (n: number, extra: Partial<Proposal>): Proposal => ({
  id: id(900 + n), campaign_id: C, source: "player", author_id: ANA, author_name: "Jo", kind: "new", target_id: null,
  entity_type: "lore", name: "", body: "", cite: "", session_id: null, confidence: null, status: "pending", result_id: null,
  decided_at: null, created_at: `2026-12-0${n}T19:00:00Z`, updated_at: `2026-12-0${n}T19:00:00Z`, comments: [], ...extra,
});
export const proposals: Proposal[] = [
  prop(1, { name: "The Drowned Bell", entity_type: "lore", body: "Fishers say a bell rings under Duskport bay the night before a storm. Nobody who dove for it came back dry." }),
  prop(2, { author_id: BO, author_name: "Alex", kind: "addition", target_id: id(30), targetName: "The Tide Guild", body: "Mira's mother paid Guild dues for twenty years and still owes them a favor." }),
  prop(3, {
    author_name: "Jo", name: "Old Netta", entity_type: "npc", status: "changes", body: "A blind net-mender who knew Rook's father.",
    comments: [
      { id: "c1", proposal_id: id(903), campaign_id: C, author_id: null, author_name: "Carter", body: "Love it. Can she be a little scary too?", created_at: "2026-12-03T20:00:00Z" },
    ],
  }),
  prop(4, { source: "transcript", author_id: null, author_name: "Transcript", name: "Captain Marrow's debt", body: "Marrow owes the Tide Guild 300 gp.", cite: "“…three hundred gold, and the Guild wants it by spring.” at 1:42:10", confidence: 0.8 }),
  prop(5, { author_id: SAM, author_name: "Sam", name: "Salt Saints", status: "approved", decided_at: "2026-12-04T01:00:00Z", body: "Sailors pray to three salt saints." }),
];
export const myPitches = proposals.filter((p) => p.author_id === ANA);

// ---- Player world map (T-10.02.04) --------------------------------------------------------
const WM_W = 1600;
const WM_H = 1100;
const worldPic = `data:image/svg+xml;utf8,${encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" width="${WM_W}" height="${WM_H}"><rect width="100%" height="100%" fill="#2b4a63"/><path d="M180 140 C 520 60 900 120 1180 260 S 1480 640 1300 900 S 700 1040 420 900 S 60 520 180 140Z" fill="#b9a77c"/><path d="M420 380 C 600 300 820 360 900 520 S 760 760 560 700 S 300 520 420 380Z" fill="#7f9461"/><path d="M1000 300 l60 -90 l60 90 z M1080 330 l50 -80 l50 80 z" fill="#6b5a45"/></svg>`,
)}`;
export const worldMap = {
  id: "wm1",
  name: "The Shattered Coast",
  url: worldPic,
  width: WM_W,
  height: WM_H,
  features: [
    { id: "f1", kind: "pin", label: "Duskport", color: "#c2410c", layer: "places", visibility: "party", at: { x: 380, y: 300 }, icon: "⌂", entityId: id(20) },
    { id: "f2", kind: "pin", label: "Saltmarsh Mill", color: "#7c2d12", layer: "places", visibility: "party", at: { x: 700, y: 640 }, icon: "⚑", entityId: id(22) },
    { id: "f3", kind: "region", label: "Greenfen", color: "#4d7c0f", layer: "political", visibility: "party", points: [{ x: 440, y: 400 }, { x: 860, y: 430 }, { x: 760, y: 700 }, { x: 470, y: 640 }] },
    { id: "f4", kind: "route", label: "Coast road", color: "#fde68a", layer: "travel", visibility: "party", points: [{ x: 380, y: 300 }, { x: 560, y: 420 }, { x: 700, y: 640 }] },
    { id: "f5", kind: "party", label: "Party", color: "#4a9eff", layer: "party", visibility: "party", at: { x: 640, y: 560 }, trail: [{ x: 380, y: 300 }, { x: 560, y: 420 }] },
  ] as Feature[],
};
export const mapShares = [
  { id: "wm1", name: "The Shattered Coast", shared: true },
  { id: "wm2", name: "Underdark", shared: false },
];
