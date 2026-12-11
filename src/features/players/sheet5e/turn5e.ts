// My turn from the full 5e sheet (card #496): the four cards follow the character's class,
// species and spells. No Magic for someone with no spells; casters get each spell on the card
// its casting time uses, with the numbers they roll. Pure, so the server, tests and previews agree.
import { classExtras, type TurnBudget, type TurnCard, type TurnOption } from "../aids";
import type { Derived } from "./derive";
import { limitedFeatures } from "./limited";
import type { Sheet5e, SpellDetail } from "./types";

/** One spell as My turn shows it: the rule text plus what to roll. */
export type TurnSpell = {
  name: string;
  level: number;
  /** Which card its casting time uses. */
  budget: TurnBudget;
  time: string;
  range: string;
  components: string;
  duration: string;
  area: string;
  /** "+5 to hit", "DC 13 DEX save", or "". */
  check: string;
  /** "2d10 Fire", "3 beams, 1d10 Force each", "2d8 + 3 healing", or "". */
  roll: string;
  text: string;
  higher: string;
  /** "Always prepared (Fiendish Legacy)" for species and subclass spells. */
  source: string;
  /** Limited-use key when it can be cast once without a slot. */
  freeKey?: string;
  ritual: boolean;
};

export function budgetOfTime(time: string): TurnBudget {
  const t = time.toLowerCase();
  if (t.startsWith("bonus")) return "bonus";
  if (t.startsWith("reaction")) return "reaction";
  return "action";
}

/** Cantrips grow at levels 5, 11 and 17. */
const tier = (level: number) => (level >= 17 ? 4 : level >= 11 ? 3 : level >= 5 ? 2 : 1);

export function spellRoll(detail: SpellDetail, s: Sheet5e, d: Derived): Pick<TurnSpell, "check" | "roll"> {
  const sp = d.spell;
  const check = detail.attack
    ? `${sp ? `+${sp.attack}` : "Spell attack"} to hit`
    : detail.save
      ? `DC ${sp?.dc ?? "?"} ${detail.save.slice(0, 3).toUpperCase()} save`
      : "";
  let roll = "";
  const m = detail.damage.match(/^(\d+)d(\d+)(.*)$/);
  if (m && detail.level === 0) {
    const n = tier(s.level);
    roll = /\bbeams?\b/i.test(detail.text + detail.higher)
      ? `${n} ${n === 1 ? "beam" : "beams"}, ${m[1]}d${m[2]}${m[3]} each`
      : `${Number(m[1]) * n}d${m[2]}${m[3]}`;
  } else if (detail.damage) roll = detail.damage;
  else if (detail.heal) {
    const plusMod = /spellcasting ability modifier/i.test(detail.text) && sp;
    roll = `${detail.heal}${plusMod ? ` + ${d.mods[sp.ability]}` : ""} healing`;
  }
  return { check, roll };
}

export function turnSpells(s: Sheet5e, d: Derived, details: Record<string, SpellDetail>): TurnSpell[] {
  const free = new Set(limitedFeatures(s, d).filter((f) => f.key.startsWith("free-")).map((f) => f.key));
  const seen = new Set<string>();
  const list = [
    ...d.autoSpells.map((a) => ({ name: a.name, level: a.level, source: `Always prepared (${a.source})` })),
    ...s.spells.map((x) => ({ name: x.name, level: x.level, source: x.source ?? "" })),
  ];
  const out: TurnSpell[] = [];
  for (const x of list) {
    const key = x.name.trim().toLowerCase();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    const det = details[key];
    const level = det?.level ?? x.level ?? 0;
    const time = det?.time ?? "Action";
    out.push({
      name: det?.name ?? x.name,
      level,
      budget: budgetOfTime(time),
      time,
      range: det?.range ?? "",
      components: det?.components ?? "",
      duration: det?.duration ?? "",
      area: det?.area ?? "",
      ...(det ? spellRoll(det, s, d) : { check: "", roll: "" }),
      text: det?.text ?? "Check this spell in your book.",
      higher: det?.higher ?? "",
      source: x.source,
      freeKey: free.has(`free-${x.name}`) ? `free-${x.name}` : undefined,
      ritual: det?.ritual ?? false,
    });
  }
  return out.sort((a, b) => a.level - b.level || a.name.localeCompare(b.name));
}

/** Limited-use features that are also something you do on your turn. */
const LIMITED_ON_TURN: Record<string, string> = {
  Rage: "rage",
  "Bardic Inspiration": "bardic-inspiration",
  "Channel Divinity": "channel-divinity",
  "Wild Shape": "wild-shape",
  "Second Wind": "second-wind",
  "Action Surge": "action-surge",
  Indomitable: "indomitable",
  "Lay on Hands": "lay-on-hands",
  "Flurry of Blows": "focus",
  "Patient Defense": "focus",
  "Step of the Wind": "focus",
  "Innate Sorcery": "innate-sorcery",
  Metamagic: "sorcery-points",
};

const SPECIES_ON_TURN: { trait: (t: string) => boolean; budget: TurnBudget; option: TurnOption }[] = [
  { trait: (t) => t.startsWith("Breath Weapon"), budget: "action", option: { name: "Breath Weapon", what: "Replace one of your attacks with a breath of your element: a 15 ft Cone or a 30 ft Line. Each creature in it makes a Dexterity save.", hint: "Breathe your element", use: "breath-weapon" } },
  { trait: (t) => t === "Stonecunning", budget: "bonus", option: { name: "Stonecunning", what: "Gain Tremorsense 60 ft for 10 minutes while on or touching stone.", hint: "Sense through stone", use: "stonecunning" } },
  { trait: (t) => t === "Adrenaline Rush", budget: "bonus", option: { name: "Adrenaline Rush", what: "Take the Dash action and gain temp HP equal to your Proficiency Bonus.", hint: "Dash + temp HP", use: "adrenaline-rush", dash: true } },
  { trait: (t) => t === "Relentless Endurance", budget: "free", option: { name: "Relentless Endurance", what: "When you drop to 0 HP but aren't killed outright, drop to 1 HP instead.", hint: "Stay at 1 HP", use: "relentless-endurance" } },
  { trait: (t) => t.startsWith("Giant Ancestry:"), budget: "free", option: { name: "Giant Ancestry", what: "Use your giant power (see your species traits on the Character page).", hint: "Your giant power", use: "giant-ancestry" } },
  { trait: (t) => t === "Large Form", budget: "bonus", option: { name: "Large Form", what: "Become Large for 10 minutes: advantage on Strength checks, +10 ft speed.", hint: "Grow Large", use: "large-form" } },
];

/** The four cards for this character. */
export function turn5e(s: Sheet5e, d: Derived, spells: TurnSpell[]): TurnCard {
  const L = Math.min(20, Math.max(1, s.level));
  const caster = !!d.spell || spells.length > 0;
  const attacks = d.attacks.map((a) => `${a.name}: +${a.bonus} to hit, ${a.damage}${a.range ? ` (${a.range})` : ""}`);
  const card: TurnCard = {
    movement: `Move up to ${d.speed} ft. You can split it around your action.`,
    action: [
      {
        name: "Attack",
        what: "Swing a weapon or make an unarmed strike. Roll d20 + your attack bonus; meet or beat their AC to hit.",
        hint: "Hit with a weapon",
        rows: attacks.length ? attacks : [`Unarmed strike: +${d.pb + d.mods.str} to hit, ${1 + d.mods.str} Bludgeoning`],
        extra: d.cls?.id === "fighter" && L >= 5 ? `Extra Attack: you attack ${L >= 20 ? 4 : L >= 11 ? 3 : 2} times with this action.` : ["barbarian", "monk", "paladin", "ranger"].includes(d.cls?.id ?? "") && L >= 5 ? "Extra Attack: you attack twice with this action." : undefined,
      },
      ...(caster
        ? [{ name: "Magic", what: "Cast a spell that takes an action, or use a magic item. Pick one of your spells below.", hint: "Cast a spell", spells: "action" as const }]
        : [{ name: "Magic", what: "Use a magic item that takes an action. You have no spells.", hint: "Use a magic item" }]),
      { name: "Dash", what: "Move again: you get your speed a second time this turn.", hint: "Move again", dash: true },
      { name: "Disengage", what: "Moving away this turn doesn't let enemies take a free swing at you.", hint: "Back away safely" },
      { name: "Dodge", what: "Until your next turn, attacks against you are at disadvantage and your Dex saves have advantage.", hint: "Be harder to hit" },
      { name: "Help", what: "Give an ally advantage on their next check, or on their next attack against an enemy next to you.", hint: "Give an ally advantage" },
      { name: "Hide", what: "Make a Stealth check while out of sight. If it works, enemies don't know where you are.", hint: "Slip out of sight" },
      { name: "Influence", what: "Try to talk someone into something: persuade, deceive, intimidate or perform.", hint: "Talk someone into it" },
      { name: "Ready", what: "Pick a trigger (\"if the door opens…\") and an action. When it happens, you act.", hint: "Wait for a trigger" },
      { name: "Search", what: "Look, listen or sense: Perception, Insight, Medicine or Survival.", hint: "Look, listen, sense" },
      { name: "Study", what: "Recall or work something out: Arcana, History, Investigation, Nature or Religion.", hint: "Recall what you know" },
      { name: "Utilize", what: "Use an object: pull a lever, drink a potion, open a tricky lock.", hint: "Use an object" },
    ],
    bonus: [],
    reaction: [
      { name: "Opportunity attack", what: "When an enemy you can reach moves away from you, take one swing at it.", hint: "Swing at a fleeing enemy", rows: attacks.slice(0, 3) },
      { name: "Readied action", what: "If you used Ready, you act when your trigger happens.", hint: "Your trigger happened" },
    ],
    free: [
      { name: "Talk", what: "Say a few words, even on other people's turns.", hint: "A few words" },
      { name: "One small thing", what: "Draw or stow a weapon, open a door, pick something up.", hint: "Draw a weapon, open a door" },
    ],
    uses: { action: 1, bonus: 1, reaction: 1 },
  };
  for (const ex of classExtras(d.cls?.id ?? "", L)) {
    const use = LIMITED_ON_TURN[ex.option.name];
    card[ex.slot].push({ ...ex.option, tag: d.cls?.name ?? "Your class", use, dash: ex.option.name === "Cunning Action" ? undefined : ex.option.dash });
  }
  const traits = d.features.flatMap((g) => g.items.map((i) => i.name));
  for (const sp of SPECIES_ON_TURN) {
    if (traits.some(sp.trait)) card[sp.budget].push({ ...sp.option, tag: "Species" });
  }
  // Spells that take a bonus action or a reaction sit on those cards by name.
  for (const b of ["bonus", "reaction"] as const) {
    const these = spells.filter((x) => x.budget === b);
    if (these.length) card[b].push({ name: b === "bonus" ? "Bonus-action spell" : "Reaction spell", what: b === "bonus" ? "Cast one of these. If you do, your action can only be a cantrip." : "Cast one of these when its trigger happens.", hint: these.map((x) => x.name).join(", "), spells: b });
  }
  return card;
}

