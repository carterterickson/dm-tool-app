// Cross-checks a parsed stat block with the game's own math (T-12.09.06).
// OCR misreads digits ("8" as "3", "+" as "4"); most numbers in a 2024 stat block can be
// derived from others, so a misread shows up as a mismatch. Every issue names a field so
// the review screen can block saving until the DM fixes or confirms it.

import {
  abilityMod,
  editDistance,
  XP_BY_CR,
  xpFits,
  type Flag,
  type Monster,
} from "./parse-statblock";
import { ENTRY_WORDS } from "./entry-words";

export type Issue = Flag;

const ABBR = {
  str: "strength",
  dex: "dexterity",
  con: "constitution",
  int: "intelligence",
  wis: "wisdom",
  cha: "charisma",
} as const;
type Abbr = keyof typeof ABBR;

const SKILL_ABILITY: Record<string, Abbr> = {
  athletics: "str",
  acrobatics: "dex",
  "sleight of hand": "dex",
  stealth: "dex",
  arcana: "int",
  history: "int",
  investigation: "int",
  nature: "int",
  religion: "int",
  "animal handling": "wis",
  insight: "wis",
  medicine: "wis",
  perception: "wis",
  survival: "wis",
  deception: "cha",
  intimidation: "cha",
  performance: "cha",
  persuasion: "cha",
};

/**
 * The block to save: what the parser read, plus each value the DM confirmed as printed
 * (an unclear save they ticked). Throws if a fix-only item is still open, so a caller
 * can never save a blank score or a dropped save.
 */
export function applyConfirmed(
  m: Monster,
  issues: Issue[],
  confirmed: Set<string>,
): Monster {
  const out: Monster = { ...m, saving_throws: { ...m.saving_throws } };
  for (const i of issues) {
    if (!confirmed.has(i.message)) throw new Error(`Unchecked: ${i.message}`);
    if (i.fixOnly) throw new Error(`Needs a fix: ${i.message}`);
    if (i.save) out.saving_throws[i.save.ability] = i.save.value;
  }
  return out;
}

export function proficiencyForCr(cr: number): number {
  return cr < 5 ? 2 : Math.min(9, Math.floor((cr - 1) / 4) + 2);
}

const HIT_DIE: Record<string, number> = {
  tiny: 4,
  small: 6,
  medium: 8,
  large: 10,
  huge: 12,
  gargantuan: 20,
};

/** Average of "NdS + B" the way stat blocks print it (rounded down). */
export function diceAverage(n: number, sides: number, bonus: number): number {
  return Math.floor((n * (sides + 1)) / 2) + bonus;
}

const sign = (n: number) => (n >= 0 ? `+${n}` : `${n}`);

/**
 * knownNames: creature names the DM already has (SRD plus their book indexes). OCR
 * misreads small-caps names ("Kosold Warrior"), so an unknown name is flagged with the
 * closest known one.
 */
export function checkStatBlock(m: Monster, knownNames: string[] = []): Issue[] {
  const out: Issue[] = [];
  const add = (field: string, message: string, fixOnly = false) =>
    out.push(fixOnly ? { field, message, fixOnly } : { field, message });

  if (m.name && knownNames.length) {
    const key = (s: string) => s.toLowerCase().replace(/[^a-z]/g, "");
    const k = key(m.name);
    if (!knownNames.some((n) => key(n) === k)) {
      let best = "";
      let bestD = Infinity;
      for (const n of knownNames) {
        const d = editDistance(key(n), k);
        if (d < bestD) [best, bestD] = [n, d];
      }
      add(
        "name",
        bestD <= Math.max(2, Math.floor(k.length / 4))
          ? `Name "${m.name}" isn't in your books or the SRD. Did OCR misread "${best}"?`
          : `Name "${m.name}" isn't in your books or the SRD. Check the spelling.`,
      );
    }
  }
  if (!m.languages) add("languages", "Languages line is missing.");
  else {
    // Languages has no math; an unknown word is often a field OCR merged into it.
    const odd = (m.languages.match(/[A-Za-z']+/g) ?? []).filter(
      (w) => !LANGUAGE_WORDS.has(w.toLowerCase().replace(/'/g, "")),
    );
    if (odd.length)
      add(
        "languages",
        `Languages has words that aren't languages (${odd.slice(0, 4).join(", ")}). Check it.`,
      );
  }

  // Creature type comes from a fixed list; anything else is a misread.
  if (m.type) {
    const t = m.type.match(/^([a-z]+)\s*(\([^)]*\))?\s*(.*)$/);
    if (!/^swarm of /.test(m.type) && (!t || !TYPES.has(t[1]) || t[3]))
      add("type", `Type "${m.type}" isn't a creature type. Check it.`);
  }

  // Fields the parser could not read at all.
  if (!m.name) add("name", "Name is missing.", true);
  if (!m.size) add("size", "Size and type line is missing.");
  if (!m.alignment) add("alignment", "Alignment is missing.");
  if (!m.armor_class.length) add("armor_class", "AC is missing.", true);
  else if (m.armor_class[0].value < 5 || m.armor_class[0].value > 30)
    add(
      "armor_class",
      `AC ${m.armor_class[0].value} is outside the usual 5 to 30. Check it.`,
    );
  if (m.hit_points === null) add("hit_points", "HP is missing.", true);
  if (m.challenge_rating === null && !m.summoned)
    add("challenge_rating", "CR is missing.", true);
  for (const [abbr, key] of Object.entries(ABBR)) {
    if (m[key] === null)
      add(
        key,
        `${abbr.toUpperCase()} score is missing or doesn't match its modifier.`,
        true,
      );
  }
  if (!m.actions.length) add("actions", "No actions found.");
  if (!Object.keys(m.speed).length) add("speed", "Speed is missing.", true);

  const mod = (a: Abbr) => {
    const s = m[ABBR[a]];
    return s === null ? null : abilityMod(s);
  };
  const cr = m.challenge_rating;
  const pb = m.proficiency_bonus;

  // CR, XP and proficiency bonus come from one table.
  if (cr !== null) {
    const xp = XP_BY_CR[String(cr)];
    if (xp === undefined)
      add("challenge_rating", `CR ${cr} is not a real challenge rating.`);
    else if (m.xp !== null && !xpFits(cr, m.xp))
      add(
        "xp",
        `CR ${cr} is worth ${xp.toLocaleString("en-US")} XP, but the block says ${m.xp.toLocaleString("en-US")}.`,
      );
    if (pb !== null && pb !== proficiencyForCr(cr))
      add(
        "proficiency_bonus",
        `CR ${cr} has PB ${sign(proficiencyForCr(cr))}, but the block says ${sign(pb)}.`,
      );
  }
  if (m.xp === null) add("xp", "XP is missing.");
  // The 2014 Monster Manual doesn't print PB; the rules take it from CR. A summon's PB
  // is its owner's.
  if (pb === null && m.format !== "2014" && !m.summoned)
    add("proficiency_bonus", "PB is missing.");
  const prof = cr !== null ? proficiencyForCr(cr) : pb;

  // Hit points: the average of the hit dice, which add CON to each die.
  if (m.hit_points !== null) {
    const hd = m.hit_dice.match(/^(\d+)d(\d+)(?:([+\-–])(\d+))?$/);
    if (!hd)
      add("hit_dice", `Hit dice "${m.hit_dice}" are missing or unreadable.`);
    else {
      const n = Number(hd[1]);
      const sides = Number(hd[2]);
      const bonus = hd[3] ? (hd[3] === "+" ? 1 : -1) * Number(hd[4]) : 0;
      const avg = diceAverage(n, sides, bonus);
      if (avg !== m.hit_points)
        add(
          "hit_points",
          `${m.hit_dice} averages ${avg}, but HP says ${m.hit_points}.`,
        );
      const con = mod("con");
      if (con !== null && bonus !== n * con)
        add(
          "hit_dice",
          `${n} dice with CON ${sign(con)} should add ${sign(n * con)}, but the block adds ${sign(bonus)}.`,
        );
      const die = HIT_DIE[m.size.split(" ")[0].toLowerCase()];
      if (die && sides !== die)
        add(
          "hit_dice",
          `${m.size} creatures use d${die} hit dice, but the block says d${sides}.`,
        );
    }
  }

  // Initiative: DEX modifier plus 0, PB or 2×PB; the score is 10 + modifier.
  if (m.initiative) {
    const dex = mod("dex");
    const { modifier, score } = m.initiative;
    if (score !== 10 + modifier)
      add(
        "initiative",
        `Initiative ${sign(modifier)} should come with a score of ${10 + modifier}, not ${score}.`,
      );
    if (
      dex !== null &&
      prof !== null &&
      ![0, prof, 2 * prof].includes(modifier - dex)
    )
      add(
        "initiative",
        `Initiative ${sign(modifier)} doesn't fit DEX ${sign(dex)} and PB ${sign(prof)}.`,
      );
  } else if (m.format !== "2014" && !m.summoned)
    // 2014 blocks and summons print no initiative.
    add("initiative", "Initiative is missing.");

  // Saves: modifier plus PB. Skills: plus PB, or 2×PB for expertise.
  for (const [a, v] of Object.entries(m.saving_throws)) {
    const base = mod(a as Abbr);
    if (base !== null && prof !== null && v - base !== prof)
      add(
        "saving_throws",
        `${a.toUpperCase()} save ${sign(v)} doesn't fit ${a.toUpperCase()} ${sign(base)} and PB ${sign(prof)}.`,
      );
  }
  for (const [skill, v] of Object.entries(m.skills)) {
    const a = SKILL_ABILITY[skill];
    if (!a) {
      add("skills", `"${skill}" is not a skill name.`);
      continue;
    }
    const base = mod(a);
    if (base !== null && prof !== null && ![prof, 2 * prof].includes(v - base))
      add(
        "skills",
        `${skill} ${sign(v)} doesn't fit ${a.toUpperCase()} ${sign(base)} and PB ${sign(prof)}.`,
      );
  }

  // Passive Perception: 10 + Perception (or WIS modifier when not proficient).
  const pp = m.senses.passive_perception;
  const perception = m.skills.perception ?? mod("wis");
  if (typeof pp !== "number") add("senses", "Passive Perception is missing.");
  else if (perception !== null && pp !== 10 + perception)
    add(
      "senses",
      `Passive Perception should be ${10 + perception}, but the block says ${pp}.`,
    );

  // Speeds and senses come in 5-foot steps.
  for (const [k, v] of Object.entries({ ...m.speed, ...m.senses })) {
    if (typeof v !== "string") continue;
    const ft = Number.parseInt(v, 10);
    if (!Number.isFinite(ft) || ft % 5 !== 0)
      add(
        k in m.speed ? "speed" : "senses",
        `${k} ${v} is not a multiple of 5 feet.`,
      );
  }

  // Rules text: every "N (XdY + Z)" average, attack bonus and save DC.
  const mods = (Object.keys(ABBR) as Abbr[])
    .map(mod)
    .filter((x): x is number => x !== null);
  const sections = [
    ["special_abilities", m.special_abilities],
    ["actions", m.actions],
    ["bonus_actions", m.bonus_actions],
    ["reactions", m.reactions],
    ["legendary_actions", m.legendary_actions],
  ] as const;
  for (const [field, entries] of sections) {
    for (const e of entries) {
      const t = e.desc.replace(/[–−]/g, "-");
      for (const d of t.matchAll(
        /(\d+)\s*\((\d+)d(\d+)\s*(?:([+-])\s*(\d+))?\)/g,
      )) {
        const avg = diceAverage(
          Number(d[2]),
          Number(d[3]),
          d[4] ? (d[4] === "+" ? 1 : -1) * Number(d[5]) : 0,
        );
        if (avg !== Number(d[1]))
          add(
            field,
            `${e.name}: ${d[0].replace(/\s+/g, " ")} should average ${avg}, not ${d[1]}.`,
          );
      }
      // A number OCR turned into a letter or symbol: "DC §", "reach S ft.", "Hit: 1O".
      const slot = t.match(
        /\b(?:DC|reach|range)\s+[OoSlIBZzTG§$]{1,2}(?=[\s.,;:)]|ft|$)|\b\d+[OoSlIBZ]\b|(?<![A-Za-z])[OSlIBZ]\d+\b|[§$£¢]/,
      );
      if (slot)
        add(
          field,
          `${e.name}: a number is unreadable ("${slot[0]}"). Type the book's value.`,
          true,
        );
      // Dice with no average printed next to them are fine; a bare average with broken dice is not.
      // 2024 "Attack Roll: +5"; 2014 "Melee Weapon Attack: +5 to hit".
      for (const a of t.matchAll(
        /Attack Roll:\s*([+-]?\d+)|Attack:\s*([+-]?\d+)\s*to hit/gi,
      )) {
        const bonus = Number(a[1] ?? a[2]);
        if (
          prof !== null &&
          mods.length &&
          !mods.some((x) => x + prof === bonus)
        )
          add(
            field,
            `${e.name}: attack ${sign(bonus)} doesn't fit any ability modifier plus PB ${sign(prof)}.`,
          );
      }
      for (const s of t.matchAll(/DC\s*(\d+)/g)) {
        const dc = Number(s[1]);
        if (
          prof !== null &&
          mods.length &&
          !mods.some((x) => 8 + x + prof === dc)
        )
          add(
            field,
            `${e.name}: DC ${dc} doesn't fit 8 + any ability modifier + PB ${sign(prof)}. Check it.`,
          );
      }
    }
  }
  // An entry-name word one or two letters off a known one is likely misread.
  for (const [field, entries] of sections)
    for (const e of entries)
      for (const w of e.name.replace(/\([^)]*\)/g, "").match(/[A-Za-z]{5,}/g) ??
        []) {
        const lw = w.toLowerCase();
        if (
          ENTRY_WORDS.has(lw) ||
          ENTRY_WORDS.has(lw.replace(/s$/, "")) ||
          ENTRY_WORDS.has(lw + "s")
        )
          continue;
        const max = lw.length >= 8 ? 2 : 1;
        let best = "";
        for (const k of ENTRY_WORDS)
          if (
            Math.abs(k.length - lw.length) <= max &&
            editDistance(k, lw) <= max
          ) {
            best = k;
            break;
          }
        if (best)
          add(
            field,
            `"${e.name}": is "${w}" a misread of "${best[0].toUpperCase() + best.slice(1)}"?`,
          );
      }

  // Multiattack names the attacks it uses; each must exist ("Storm Blade" lost to OCR).
  const multi = m.actions.find((a) => /^Multiattack/i.test(a.name));
  if (multi) {
    const names = [
      ...m.special_abilities,
      ...m.actions,
      ...m.bonus_actions,
      ...m.reactions,
      ...m.legendary_actions,
    ].map((a) => entryKey(a.name));
    const refs = new Set<string>();
    const d = multi.desc;
    for (const r of d.matchAll(
      /\b(?:one|two|three|four|five|six)\s+((?:[A-Z][\w'-]*\s+){1,3}?)attacks?\b/g,
    ))
      refs.add(r[1].trim());
    for (const r of d.matchAll(
      /\busing\s+((?:[A-Z][\w'-]*\s*){1,3}?)\s+(?:or|and)\s+((?:[A-Z][\w'-]*\s*){1,3}?)(?=\s+in any|[.,])/g,
    )) {
      refs.add(r[1].trim());
      refs.add(r[2].trim());
    }
    for (const r of d.matchAll(
      /\buse of\s+(?:\([A-Z]\)\s+)?((?:[A-Z][\w'-]*\s*){1,3})/g,
    ))
      refs.add(r[1].trim());
    // 2014: "one with its bite and two with its claws".
    for (const r of d.matchAll(
      /\bwith its ([a-z][a-z'-]*(?: [a-z][a-z'-]*)?)(?=\s+(?:and|or|attacks?)\b|[.,;:]|$)/g,
    ))
      refs.add(r[1].trim());
    for (const ref of refs) {
      const k = entryKey(ref);
      const k1 = k.replace(/s$/, "");
      if (
        k &&
        !names.some(
          (n) =>
            n === k ||
            n.startsWith(k) ||
            n.startsWith(k1) ||
            (n.length >= 4 && k.startsWith(n)),
        )
      )
        add(
          "actions",
          `Multiattack uses "${ref}", but no entry has that name. OCR may have dropped it (or the book misprints it).`,
        );
    }
  }
  return out;
}

const TYPES = new Set([
  "aberration",
  "beast",
  "celestial",
  "construct",
  "dragon",
  "elemental",
  "fey",
  "fiend",
  "giant",
  "humanoid",
  "monstrosity",
  "ooze",
  "plant",
  "undead",
]);

const entryKey = (s: string) =>
  s
    .replace(/\s*\([^)]*\)/g, "")
    .toLowerCase()
    .replace(/[^a-z]/g, "");

// Words a 2024 Languages line uses: the languages, plus the phrases around them.
const LANGUAGE_WORDS = new Set(
  `abyssal all allow and any aquan auran bear blink boar but can cant celestial
  commands common creature creatures deep doesn dog draconic druidic elvish five
  form ft giant given gnoll goblin ignan in infernal language languages none one
  only other otyugh plus primordial rat receiving respond sahuagin speak speech
  sylvan t telepathically telepathy terran that the them thieves three tiger to two
  undercommon understand understands with wolf worg works dwarvish gnomish
  halfling orc sign it its knew life knows of a an or choice creator sphinx
  bullywug grell gith githyanki githzerai hook horror modron slaad umber hulk
  yeti troglodyte kenku kobold lizardfolk merfolk minotaur ogre troll yuan ti
  isn speaks mimic sounds voices cannot range miles mile feet up
  four six can't doesn't usually rarely you your know more master owner previous
  creators spoken by grung kruthik vegepygmy tlincalli spiders eidolon vargouille
  before becoming`
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w.replace(/'/g, "")),
);
