// Player aids for newer players (F-10.06). Plain-language rules in our own words (D&D 2024 core
// turn structure), class extras by level, a roleplay prompt card, and a short glossary.
// Pure functions: no database, so they run on the server, in tests and in previews alike.

export type SheetStats = {
  /** Full-length character picture for the portal hero (the face is pc_sheets.portrait_url). */
  art_url?: string;
  class?: string;
  level?: string;
  species?: string;
  ac?: string;
  hp_max?: string;
  speed?: string;
  init?: string;
  passive?: string;
  saves?: string;
  /** Spell slots by level, e.g. { "1": "4", "2": "2" }. */
  slots?: Record<string, string>;
};

export type TurnOption = {
  name: string;
  /** The full rule, shown when a player taps the option. */
  what: string;
  /** Two to five words for the at-a-glance cards (issue #415). */
  hint?: string;
  tag?: string;
  /** Using it gives this many extra uses this turn, e.g. Action Surge adds one action. */
  grants?: Partial<Record<TurnBudget, number>>;
  /** Limited-use key (sheet5e/limited.ts) that performing this spends. */
  use?: string;
  /** Performing it gives your speed again (Dash). */
  dash?: boolean;
  /** Lines with numbers to roll, e.g. each weapon's to-hit and damage. */
  rows?: string[];
  /** One more rule line shown under the rows. */
  extra?: string;
  /** Shows the character's spells of this casting time to pick from. */
  spells?: TurnBudget;
};
/** Title of the journal entries the character sheet's Quick notes box makes (card #532). */
export const QUICK_NOTE = "Quick note";

export type TurnBudget = "action" | "bonus" | "reaction" | "free";
export type TurnCard = {
  movement: string;
  action: TurnOption[];
  bonus: TurnOption[];
  reaction: TurnOption[];
  free: TurnOption[];
  /** How many of each a player gets on a normal turn. Free things have no limit. */
  uses: { action: number; bonus: number; reaction: number };
};

export const SAVE_ABILITIES = [
  { key: "str", label: "STR", name: "Strength" },
  { key: "dex", label: "DEX", name: "Dexterity" },
  { key: "con", label: "CON", name: "Constitution" },
  { key: "int", label: "INT", name: "Intelligence" },
  { key: "wis", label: "WIS", name: "Wisdom" },
  { key: "cha", label: "CHA", name: "Charisma" },
] as const;
export type SaveAbility = (typeof SAVE_ABILITIES)[number]["key"];

/**
 * Splits a saves line like "Str +5, Con +4" or "Strength +5 Dexterity -1" into one bonus per ability.
 * `rest` holds any text that wasn't a bonus (e.g. "adv. vs poison"), so nothing the player wrote is lost.
 */
export function parseSaves(text: string): { bonus: Partial<Record<SaveAbility, string>>; rest: string } {
  const bonus: Partial<Record<SaveAbility, string>> = {};
  const re = /\b(str|dex|con|int|wis|cha)[a-z]*\.?\s*([+−-]?\s*\d{1,2})\b/gi;
  const rest = (text ?? "")
    .replace(re, (_, ab: string, n: string) => {
      const key = ab.toLowerCase() as SaveAbility;
      const v = signedBonus(n);
      if (v && !bonus[key]) bonus[key] = v;
      return " ";
    })
    .replace(/^[\s,;]+|[\s,;]+$/g, "")
    .replace(/(?:\s*[,;]\s*){2,}/g, ", ")
    .trim();
  return { bonus, rest };
}

/** "+5", "5", "-1", "−1" become "+5" / "-1"; anything else becomes "". */
export function signedBonus(v: string): string {
  const t = (v ?? "").replace(/\s+/g, "").replace("−", "-");
  if (!/^[+-]?\d{1,2}$/.test(t)) return "";
  const n = Number(t);
  return `${n >= 0 ? "+" : ""}${n}`;
}

/** Longest "Other save notes" a player can write (parked note from PR 481: 60 cut real notes short). */
export const SAVE_NOTES_MAX = 80;
/** Six bonuses ("Str +10, " x6) plus the notes always fit, so a saved line is never cut. */
export const SAVES_LINE_MAX = 140;

/** One bonus per ability back to the saves line every other screen reads: "Str +5, Dex +2". */
export function formatSaves(bonus: Partial<Record<SaveAbility, string>>, rest = ""): string {
  const parts = SAVE_ABILITIES.flatMap(({ key }) => {
    const v = signedBonus(bonus[key] ?? "");
    return v ? [`${key[0].toUpperCase()}${key.slice(1)} ${v}`] : [];
  });
  if (rest.trim()) parts.push(rest.trim());
  return parts.join(", ");
}

/** Read stats JSON from the database into strings, ignoring junk. */
export function readStats(json: unknown): SheetStats {
  if (!json || typeof json !== "object" || Array.isArray(json)) return {};
  const o = json as Record<string, unknown>;
  const s: SheetStats = {};
  for (const k of ["class", "level", "species", "ac", "hp_max", "speed", "init", "passive", "saves"] as const) {
    const v = o[k];
    if (typeof v === "string" || typeof v === "number") s[k] = String(v).slice(0, k === "saves" ? SAVES_LINE_MAX : 80);
  }
  if (o.slots && typeof o.slots === "object" && !Array.isArray(o.slots)) {
    const slots: Record<string, string> = {};
    for (const [k, v] of Object.entries(o.slots as Record<string, unknown>)) {
      if (/^[1-9]$/.test(k) && (typeof v === "string" || typeof v === "number") && String(v).trim()) slots[k] = String(v);
    }
    if (Object.keys(slots).length) s.slots = slots;
  }
  if (typeof o.art_url === "string" && /^(https:\/\/|\/(?!\/))/.test(o.art_url) && o.art_url.length <= 500) s.art_url = o.art_url;
  return s;
}

const CLASSES = /\b(artificer|barbarian|bard|cleric|druid|fighter|monk|paladin|ranger|rogue|sorcerer|warlock|wizard)\b/i;

/**
 * Stats the DM already wrote on the PC's wiki page (fields, and a summary like "Elf cleric of Velura 3"),
 * used to fill any blanks on the player's own sheet. The player's own values always win.
 */
export function sheetDefaults(fields: Record<string, string>, summary: string): SheetStats {
  const s: SheetStats = {};
  for (const k of ["ac", "hp_max", "speed", "init", "passive", "saves"] as const) {
    const v = fields[k]?.trim();
    if (v) s[k] = v.slice(0, 80);
  }
  const m = CLASSES.exec(summary);
  if (m) {
    const species = summary.slice(0, m.index).trim();
    const rest = summary.slice(m.index).trim();
    const lvl = /\s(\d{1,2})\s*$/.exec(rest);
    const cls = (lvl ? rest.slice(0, lvl.index) : rest).trim();
    if (species && species.length <= 40) s.species = species;
    s.class = cls;
    if (lvl) s.level = lvl[1];
  }
  return s;
}

/** The player's sheet stats with blanks filled from sheetDefaults(). */
export function withDefaults(stats: SheetStats, defaults: SheetStats): SheetStats {
  const out: SheetStats = { ...stats };
  for (const [k, v] of Object.entries(defaults) as [keyof SheetStats, string][]) {
    if (k === "slots" || k === "art_url") continue;
    if (!out[k]) (out as Record<string, unknown>)[k] = v;
  }
  return out;
}

/** "3 slots of level 1, 2 of level 2" from a slots map. */
export function slotLine(slots: Record<string, string> | undefined): string {
  if (!slots) return "";
  return Object.entries(slots)
    .sort((a, b) => Number(a[0]) - Number(b[0]))
    .map(([lvl, n]) => `${n} × level ${lvl}`)
    .join(", ");
}

const ACTIONS: TurnOption[] = [
  { name: "Attack", what: "Swing a weapon or make an unarmed strike. Roll d20 + your attack bonus; meet or beat their AC to hit.", hint: "Hit with a weapon" },
  { name: "Magic", what: "Cast a spell that takes an action, or use a magic item.", hint: "Cast a spell or use a magic item" },
  { name: "Dash", what: "Move again: you get your speed a second time this turn.", hint: "Move again" },
  { name: "Disengage", what: "Moving away this turn doesn't let enemies take a free swing at you.", hint: "Back away safely" },
  { name: "Dodge", what: "Until your next turn, attacks against you are at disadvantage and your Dex saves have advantage.", hint: "Be harder to hit" },
  { name: "Help", what: "Give an ally advantage on their next check, or on their next attack against an enemy next to you.", hint: "Give an ally advantage" },
  { name: "Hide", what: "Make a Stealth check while out of sight. If it works, enemies don't know where you are.", hint: "Slip out of sight" },
  { name: "Influence", what: "Try to talk someone into something: persuade, deceive, intimidate or perform.", hint: "Talk someone into it" },
  { name: "Ready", what: "Pick a trigger (\"if the door opens…\") and an action. When it happens, you act.", hint: "Wait for a trigger" },
  { name: "Search", what: "Look, listen or sense: Perception, Insight, Medicine or Survival.", hint: "Look, listen, sense" },
  { name: "Study", what: "Recall or work something out: Arcana, History, Investigation, Nature or Religion.", hint: "Recall what you know" },
  { name: "Utilize", what: "Use an object: pull a lever, drink a potion, open a tricky lock.", hint: "Use an object" },
];

const REACTIONS: TurnOption[] = [
  { name: "Opportunity attack", what: "When an enemy you can reach moves away from you, take one swing at it.", hint: "Swing at a fleeing enemy" },
  { name: "Readied action", what: "If you used Ready, you act when your trigger happens.", hint: "Your trigger happened" },
];

const FREE: TurnOption[] = [
  { name: "Talk", what: "Say a few words, even on other people's turns.", hint: "A few words" },
  { name: "One small thing", what: "Draw or stow a weapon, open a door, pick something up.", hint: "Draw a weapon, open a door" },
];

type ClassExtra = { level: number; slot: "action" | "bonus" | "reaction" | "free"; option: TurnOption };

const CLASS_EXTRAS: Record<string, ClassExtra[]> = {
  barbarian: [{ level: 1, slot: "bonus", option: { name: "Rage", what: "Hit harder and shrug off weapon damage for a while. Not while wearing heavy armor.", hint: "Hit harder, take less" } }],
  bard: [{ level: 1, slot: "bonus", option: { name: "Bardic Inspiration", what: "Give an ally a die they can add to a roll that fails.", hint: "Give an ally a bonus die" } }],
  cleric: [{ level: 2, slot: "action", option: { name: "Channel Divinity", what: "Call on your god for a special power (see your features).", hint: "Call on your god" } }],
  druid: [{ level: 2, slot: "bonus", option: { name: "Wild Shape", what: "Turn into a beast you know.", hint: "Become a beast" } }],
  fighter: [
    { level: 1, slot: "bonus", option: { name: "Second Wind", what: "Catch your breath and heal a little.", hint: "Heal a little" } },
    { level: 2, slot: "free", option: { name: "Action Surge", what: "Once per rest, take one extra action this turn.", hint: "One extra action", grants: { action: 1 } } },
    { level: 9, slot: "free", option: { name: "Indomitable", what: "Reroll a saving throw you failed, adding your Fighter level. You must use the new roll.", hint: "Reroll a failed save" } },
  ],
  monk: [
    { level: 1, slot: "bonus", option: { name: "Martial Arts strike", what: "After you attack, make one more unarmed strike.", hint: "One more unarmed hit" } },
    { level: 2, slot: "bonus", option: { name: "Flurry of Blows", what: "Spend 1 Focus Point to make two unarmed strikes.", hint: "Two quick strikes (1 Focus)" } },
    { level: 2, slot: "bonus", option: { name: "Patient Defense", what: "Take the Disengage action for free, or spend 1 Focus Point to Disengage and Dodge.", hint: "Disengage, or Dodge too" } },
    { level: 2, slot: "bonus", option: { name: "Step of the Wind", what: "Take the Dash action for free, or spend 1 Focus Point to Dash and Disengage, and your jump distance doubles.", hint: "Dash, or Disengage too" } },
  ],
  paladin: [
    { level: 1, slot: "bonus", option: { name: "Lay on Hands", what: "Touch someone and heal them from your pool of healing.", hint: "Heal by touch" } },
    { level: 2, slot: "free", option: { name: "Divine Smite", what: "When you hit, spend a spell slot to add radiant damage.", hint: "Radiant damage on a hit" } },
  ],
  ranger: [{ level: 1, slot: "bonus", option: { name: "Hunter's Mark", what: "Mark one target; your hits on it do extra damage.", hint: "Extra damage on one target" } }],
  rogue: [
    { level: 1, slot: "free", option: { name: "Sneak Attack", what: "Once a turn, extra damage when you have advantage or an ally is next to the target.", hint: "Extra damage once a turn" } },
    { level: 2, slot: "bonus", option: { name: "Cunning Action", what: "Dash, Disengage or Hide as a bonus action.", hint: "Dash, Disengage or Hide" } },
    { level: 5, slot: "reaction", option: { name: "Uncanny Dodge", what: "Halve the damage of one attack that hits you.", hint: "Halve one hit" } },
  ],
  sorcerer: [
    { level: 1, slot: "bonus", option: { name: "Innate Sorcery", what: "For 1 minute, your spell save DC goes up by 1 and you have advantage on spell attack rolls.", hint: "+1 DC, advantage on spell attacks" } },
    { level: 2, slot: "free", option: { name: "Metamagic", what: "Spend sorcery points to twist a spell (farther, quieter, twinned…).", hint: "Twist a spell" } },
  ],
  warlock: [{ level: 1, slot: "free", option: { name: "Pact Magic", what: "Your few spell slots come back on a short rest. Use them freely.", hint: "Slots return on a short rest" } }],
  wizard: [{ level: 1, slot: "free", option: { name: "Ritual casting", what: "Cast a ritual spell from your book without a slot if you have 10 extra minutes.", hint: "Cast a ritual without a slot" } }],
};

/** Class options on the turn cards at this level. */
export function classExtras(cls: string, level: number) {
  return (CLASS_EXTRAS[cls] ?? []).filter((e) => level >= e.level);
}

const CASTERS = new Set(["bard", "cleric", "druid", "paladin", "ranger", "sorcerer", "warlock", "wizard"]);

/** Everything a player can do on their turn, with their class extras (T-10.06.01). */
export function turnCard(stats: SheetStats): TurnCard {
  const cls = (stats.class ?? "").trim().toLowerCase().split(/\s+/)[0] ?? "";
  const level = Number.parseInt(stats.level ?? "", 10) || 1;
  const card: TurnCard = {
    movement: `Move up to ${stats.speed?.trim() || "30"} ft. You can split it around your action.`,
    action: [...ACTIONS],
    bonus: [],
    reaction: [...REACTIONS],
    free: [...FREE],
    uses: { action: 1, bonus: 1, reaction: 1 },
  };
  for (const extra of CLASS_EXTRAS[cls] ?? []) {
    if (level >= extra.level) card[extra.slot].push({ ...extra.option, tag: "Your class" });
  }
  if (CASTERS.has(cls) || stats.slots) {
    card.bonus.push({ name: "Bonus-action spell", what: "Some spells take a bonus action. If you cast one, your action can only be a cantrip.", hint: "A quick spell" });
  }
  return card;
}

export type RoleplaySheet = { name: string; want?: string; fear?: string; voice?: string };

/** A small seeded random so the same seed gives the same prompts (stable on reload). */
export function seeded(seed: string) {
  let h = 2166136261;
  for (const ch of seed) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  };
}

const LINES_WANT = [
  "Ask someone here if they can help you get closer to {want}.",
  "Say out loud why {want} matters to you.",
  "Notice something in the room that reminds you of {want}, and point it out.",
];
const LINES_FEAR = [
  "Admit you're uneasy: this reminds you of {fear}.",
  "Change the subject quickly when anyone gets near {fear}.",
  "Ask the others what they'd do if {fear} happened.",
];
const LINES_ANY = [
  "Ask the person in front of you a question about themselves.",
  "Tell the party what your character thinks we should do next, and why.",
  "Compliment or tease another character.",
  "Describe one thing your character does with their hands right now.",
  "Share a short memory from before the adventure.",
  "Disagree with someone, politely or not.",
];

/** Roleplay prompt card (T-10.06.03): want, fear, voice tip and three things to say now. */
export function roleplayCard(sheet: RoleplaySheet, seed: string) {
  const rand = seeded(seed + sheet.name);
  const pick = <T,>(list: T[]) => list[Math.floor(rand() * list.length)];
  const lines: string[] = [];
  const want = sheet.want?.trim();
  const fear = sheet.fear?.trim();
  if (want) lines.push(pick(LINES_WANT).replace("{want}", lower(want)));
  if (fear) lines.push(pick(LINES_FEAR).replace("{fear}", lower(fear)));
  const pool = [...LINES_ANY];
  while (lines.length < 3) {
    const i = Math.floor(rand() * pool.length);
    lines.push(pool.splice(i, 1)[0]);
  }
  return {
    want: want || "Not written yet. What does your character want most right now?",
    fear: fear || "Not written yet. What would your character hate to see happen?",
    voice: sheet.voice?.trim() || "Pick one habit: a phrase you repeat, a way you stand, or how fast you talk.",
    lines,
  };
}

function lower(s: string) {
  return s.charAt(0).toLowerCase() + s.slice(1).replace(/[.!]+$/, "");
}

/** Rules terms in plain words, with an example (T-10.06.05), grouped for the Rules dropdown (card #558). */
export const GLOSSARY: { group: string; term: string; what: string; example: string }[] = [
  { group: "Rolls", term: "Ability check", what: "Roll d20 + a skill or ability bonus to see if you pull something off.", example: "Climbing a wet wall: Athletics check, DM says 15 or higher." },
  { group: "Rolls", term: "Advantage", what: "Roll two d20s and keep the higher one.", example: "Attacking an enemy who is knocked prone next to you." },
  { group: "Rolls", term: "Disadvantage", what: "Roll two d20s and keep the lower one.", example: "Shooting at something you can't see." },
  { group: "Rolls", term: "Saving throw", what: "A roll to resist something bad happening to you.", example: "A fireball: Dexterity save to take half damage." },
  { group: "Rolls", term: "DC", what: "The number you need to reach on a check or save.", example: "DC 13 Wisdom save: roll d20 + Wisdom save bonus, 13 or more succeeds." },
  { group: "Rolls", term: "Proficiency bonus", what: "A bonus you add to things you're trained in. Grows with level (+2 at level 1).", example: "A level 5 fighter adds +3 to weapon attacks." },
  { group: "Your turn", term: "Initiative", what: "Who goes first in a fight. Roll d20 + your initiative bonus.", example: "Highest goes first, then down the list." },
  { group: "Your turn", term: "Bonus action", what: "A small extra thing some features let you do on your turn. Only one per turn.", example: "A rogue hiding after attacking." },
  { group: "Your turn", term: "Reaction", what: "One quick response you can take even on someone else's turn. Comes back at the start of your turn.", example: "Swinging at an enemy who runs past you." },
  { group: "Your turn", term: "Opportunity attack", what: "When you leave an enemy's reach without Disengaging, they get a free swing.", example: "Running past the ogre to reach the door." },
  { group: "Defense and health", term: "Armor Class (AC)", what: "How hard you are to hit. An attack must meet or beat it.", example: "AC 15 means the enemy needs 15 or more on their attack roll." },
  { group: "Defense and health", term: "Cover", what: "Something between you and the attacker makes you harder to hit.", example: "Half cover behind a low wall: +2 AC." },
  { group: "Defense and health", term: "Hit points (HP)", what: "How much harm you can take. At 0 you fall unconscious and start death saves.", example: "At 0 HP, roll d20 each turn: 10+ is a success, three successes and you stabilize." },
  { group: "Defense and health", term: "Concentration", what: "Some spells last only while you keep focus. Taking damage means a Constitution save to keep it. Only one at a time.", example: "Hit while holding Bless: save DC 10 or half the damage, whichever is higher." },
  { group: "Rests", term: "Short rest", what: "An hour of downtime. Spend Hit Dice to heal; some features come back.", example: "A warlock gets spell slots back." },
  { group: "Rests", term: "Long rest", what: "A full night's sleep. Get all HP and most features back.", example: "Spell slots return for most casters." },
  { group: "Conditions", term: "Blinded", what: "You can't see. Attacks against you have advantage; your attacks have disadvantage.", example: "Caught in magical darkness." },
  { group: "Conditions", term: "Charmed", what: "You can't attack the charmer, and they have advantage on social checks with you.", example: "A vampire's gaze makes you see it as a friend." },
  { group: "Conditions", term: "Deafened", what: "You can't hear, so you fail any check that needs hearing.", example: "A blast leaves your ears ringing." },
  { group: "Conditions", term: "Exhaustion", what: "Each level gives -2 to every d20 roll and -5 ft speed. Level 6 is death. A long rest removes one level.", example: "Marching through the night without sleep." },
  { group: "Conditions", term: "Frightened", what: "Disadvantage on checks and attacks while you can see what scares you, and you can't move closer to it.", example: "A dragon's roar makes you back away." },
  { group: "Conditions", term: "Grappled", what: "Your speed is 0 until you escape, and you have disadvantage attacking anyone but the grappler.", example: "An ogre grabs you; use your action to break free." },
  { group: "Conditions", term: "Incapacitated", what: "You can't take actions, bonus actions or reactions, and you lose concentration.", example: "Knocked senseless by a powerful blow." },
  { group: "Conditions", term: "Invisible", what: "You can't be seen. Your attacks have advantage; attacks against you have disadvantage.", example: "Sneaking past guards under an Invisibility spell." },
  { group: "Conditions", term: "Paralyzed", what: "Incapacitated, speed 0, you fail Str and Dex saves. Hits from within 5 ft are critical hits.", example: "Hold Person locks you in place." },
  { group: "Conditions", term: "Petrified", what: "Turned to stone: incapacitated, resistant to all damage, and you don't age.", example: "A basilisk's gaze." },
  { group: "Conditions", term: "Poisoned", what: "Disadvantage on attack rolls and ability checks.", example: "Bitten by a giant spider." },
  { group: "Conditions", term: "Prone", what: "Knocked down. Attacks from next to you get advantage, attacks from far away get disadvantage; standing costs half your movement.", example: "Tripped by a wolf." },
  { group: "Conditions", term: "Restrained", what: "Speed 0. Your attacks have disadvantage, attacks against you have advantage, and Dex saves have disadvantage.", example: "Tangled in a Web spell." },
  { group: "Conditions", term: "Stunned", what: "Incapacitated, you fail Str and Dex saves, and attacks against you have advantage.", example: "A monk's Stunning Strike lands." },
  { group: "Conditions", term: "Unconscious", what: "Incapacitated and prone, and you drop what you hold. Hits from within 5 ft are critical hits.", example: "Dropping to 0 hit points." },
];
