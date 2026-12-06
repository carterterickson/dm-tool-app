// Turns the text of a selection into the block to review: parse it, merge in a second
// read (the PDF's own text layer) when there is one, apply every fix the game's math
// proves, and attach one-tap choices to what's left (T-12.09.08).
// Pure, so the review screen and the accuracy benchmark run the same steps.
//
// A fix is applied only when two independent readings agree on the value, e.g. the
// hit dice and CON both give the HP, or CR and PB both give the XP. Anything a single
// misread could explain stays flagged, with the candidate values as buttons.

import { ENTRY_WORDS } from "./entry-words";
import { REFERENCE_FIELDS, type Reference } from "./reference";
import {
  abilityMod,
  editDistance,
  XP_BY_CR,
  type Ability,
  type Flag,
  type Monster,
  parseStatBlock,
} from "./parse-statblock";
import {
  checkStatBlock,
  diceAverage,
  proficiencyForCr,
  type Issue,
} from "./check-statblock";
import { layerAgrees } from "./layer-text";

/** Something the tool changed on its own, shown to the DM with the reason. */
export type Fix = { field: string; message: string };

export type Choice = { label: string; apply: (m: Monster) => void };

export type ReviewIssue = Issue & { choices?: Choice[] };

export type Review = {
  monster: Monster;
  fixes: Fix[];
  issues: ReviewIssue[];
  warnings: string[];
  /** Which read each value came from, when the text layer was used. */
  usedLayer: boolean;
};

const ABIL = [
  ["str", "strength"],
  ["dex", "dexterity"],
  ["con", "constitution"],
  ["int", "intelligence"],
  ["wis", "wisdom"],
  ["cha", "charisma"],
] as const;
type Abbr = (typeof ABIL)[number][0];
type ScoreKey = (typeof ABIL)[number][1];

const SECTIONS = [
  "special_abilities",
  "actions",
  "bonus_actions",
  "reactions",
  "legendary_actions",
] as const;

const sign = (n: number) => (n >= 0 ? `+${n}` : `${n}`);
const clone = (m: Monster): Monster => structuredClone(m);

/** A part of the block both reads can supply, and the flag fields that belong to it. */
type Group = {
  key: string;
  label: string;
  fields: string[];
  get: (m: Monster) => unknown;
  take: (dst: Monster, src: Monster) => void;
};

const sectionKey = (xs: Ability[]) =>
  xs
    .map(
      (a) =>
        a.name.toLowerCase().replace(/[^a-z]/g, "") +
        ":" +
        (a.desc.match(/\d+d\d+|\d+/g) ?? []).join(" "),
    )
    .join("|");

const GROUPS: Group[] = [
  {
    key: "typeline",
    label: "Size, type and alignment",
    fields: ["size", "type", "alignment"],
    get: (m) => [m.size, m.type, m.alignment].join("|").toLowerCase(),
    take: (d, s) => {
      d.size = s.size;
      d.type = s.type;
      d.alignment = s.alignment;
    },
  },
  {
    key: "ac",
    label: "AC",
    fields: ["armor_class"],
    get: (m) => m.armor_class[0]?.value ?? null,
    take: (d, s) => (d.armor_class = structuredClone(s.armor_class)),
  },
  {
    key: "initiative",
    label: "Initiative",
    fields: ["initiative"],
    get: (m) => (m.initiative ? JSON.stringify(m.initiative) : null),
    take: (d, s) => (d.initiative = s.initiative && { ...s.initiative }),
  },
  {
    key: "hp",
    label: "HP",
    fields: ["hit_points", "hit_dice"],
    get: (m) =>
      m.hit_points === null ? null : `${m.hit_points} ${m.hit_dice}`,
    take: (d, s) => {
      d.hit_points = s.hit_points;
      d.hit_dice = s.hit_dice;
    },
  },
  {
    key: "speed",
    label: "Speed",
    fields: ["speed"],
    get: (m) =>
      Object.keys(m.speed).length ? JSON.stringify(sorted(m.speed)) : null,
    take: (d, s) => (d.speed = { ...s.speed }),
  },
  ...ABIL.map(([abbr, key]): Group => ({
    key,
    label: abbr.toUpperCase(),
    fields: [key, "abilities"],
    get: (m) => m[key],
    take: (d, s) => (d[key] = s[key]),
  })),
  {
    key: "saves",
    label: "Saving throws",
    fields: ["saving_throws"],
    get: (m) => JSON.stringify(sorted(m.saving_throws)),
    take: (d, s) => (d.saving_throws = { ...s.saving_throws }),
  },
  {
    key: "skills",
    label: "Skills",
    fields: ["skills"],
    get: (m) => JSON.stringify(sorted(m.skills)),
    take: (d, s) => (d.skills = { ...s.skills }),
  },
  ...(
    [
      "damage_vulnerabilities",
      "damage_resistances",
      "damage_immunities",
      "condition_immunities",
    ] as const
  ).map((key): Group => ({
    key,
    label: key.replace(/_/g, " "),
    fields: [key],
    get: (m) => m[key].map((x) => x.replace(/[^a-z,]/g, "")).join(","),
    take: (d, s) => (d[key] = [...s[key]]),
  })),
  {
    key: "senses",
    label: "Senses",
    fields: ["senses"],
    get: (m) =>
      Object.keys(m.senses).length ? JSON.stringify(sorted(m.senses)) : null,
    take: (d, s) => (d.senses = { ...s.senses }),
  },
  {
    key: "languages",
    label: "Languages",
    fields: ["languages"],
    get: (m) => m.languages.toLowerCase().replace(/[^a-z]/g, "") || null,
    take: (d, s) => (d.languages = s.languages),
  },
  {
    key: "cr",
    label: "CR",
    fields: ["challenge_rating", "xp", "proficiency_bonus"],
    get: (m) =>
      m.challenge_rating === null
        ? null
        : `${m.challenge_rating} ${m.xp} ${m.proficiency_bonus}`,
    take: (d, s) => {
      d.challenge_rating = s.challenge_rating;
      d.xp = s.xp;
      d.xp_in_lair = s.xp_in_lair;
      d.proficiency_bonus = s.proficiency_bonus;
    },
  },
  ...SECTIONS.map((key): Group => ({
    key,
    label: key === "special_abilities" ? "Traits" : titleWords(key),
    fields: [key],
    get: (m) => (m[key].length ? sectionKey(m[key]) : null),
    take: (d, s) => {
      d[key] = structuredClone(s[key]);
      if (key === "legendary_actions")
        d.legendary_actions_intro = s.legendary_actions_intro;
    },
  })),
];

function titleWords(s: string) {
  const t = s.replace(/_/g, " ");
  return t[0].toUpperCase() + t.slice(1);
}
function sorted<T>(o: Record<string, T>): Record<string, T> {
  return Object.fromEntries(
    Object.entries(o).sort(([a], [b]) => a.localeCompare(b)),
  );
}

/** Whole-selection flags that really belong to one part of the block. */
function groupOfIssue(i: Issue): string[] {
  if (i.field === "block") {
    if (/^No Actions found/.test(i.message)) return ["actions"];
    if (/stops mid-sentence/.test(i.message)) return [...SECTIONS];
    if (/^Only \d of the 6 ability/.test(i.message))
      return ABIL.map(([, k]) => k);
    return ["block"];
  }
  return GROUPS.filter((g) => g.fields.includes(i.field)).map((g) => g.key);
}

type Read = {
  monster: Monster;
  flags: Flag[];
  issues: Issue[];
  warnings: string[];
  fixes: Fix[];
};

function read(text: string, knownNames: string[]): Read {
  const p = parseStatBlock(text);
  return {
    monster: p.monster,
    flags: p.flags,
    issues: [...p.flags, ...checkStatBlock(p.monster, knownNames)],
    warnings: p.warnings,
    fixes: p.fixes,
  };
}

const NAME_WORDS = new Set(
  `adult young ancient wyrmling elder greater lesser giant dragon death kiss
  warrior chief captain priest mage lord lady king queen spawn swarm of the
  champion guard scout elite master knight soldier shaman`.split(/\s+/),
);

const nameKey = (s: string) => s.toLowerCase().replace(/[^a-z]/g, "");

/**
 * Merge two reads of one block. The read with fewer issues leads; for each part where
 * the leader failed a check and the other read passes, the other read's value is used.
 * Where both pass but disagree, the DM picks (both values are offered).
 */
function merge(
  a: Read,
  b: Read,
  secondSource: "layer" | "ocr",
): {
  monster: Monster;
  flags: Flag[];
  fixes: Fix[];
  conflicts: ReviewIssue[];
  used: boolean;
} {
  const ocrLeads = a.issues.length <= b.issues.length;
  const [lead, other] = ocrLeads ? [a, b] : [b, a];
  const [first, second] =
    secondSource === "layer"
      ? ["the OCR", "the PDF's own text layer"]
      : ["the first OCR read", "the sharper second read"];
  const [leadName, otherName] = ocrLeads ? [first, second] : [second, first];
  const names =
    secondSource === "layer"
      ? "the OCR and the PDF's own text layer"
      : "the two OCR reads";
  const out = clone(lead.monster);
  const fixes: Fix[] = [];
  const conflicts: ReviewIssue[] = [];
  const touched = (r: Read, g: Group) =>
    r.issues.filter((i) => groupOfIssue(i).includes(g.key));
  // Usable only if it is the same creature and mostly agrees.
  let agree = 0;
  let both = 0;
  for (const g of GROUPS) {
    const x = g.get(lead.monster);
    const y = g.get(other.monster);
    if (x === null || y === null) continue;
    both++;
    if (x === y) agree++;
  }
  const na = nameKey(lead.monster.name);
  const nb = nameKey(other.monster.name);
  const sameName =
    !!na &&
    !!nb &&
    (na === nb ||
      editDistance(na, nb) <=
        Math.max(1, Math.floor(Math.min(na.length, nb.length) / 5)));
  if (!layerAgrees(agree, both, sameName))
    // An unusable layer is ignored: the OCR read stands on its own.
    return {
      monster: clone(a.monster),
      flags: a.flags,
      fixes: a.fixes,
      conflicts,
      used: false,
    };

  // The name has no math. When the reads spell it differently, keep the spelling whose
  // words are real: used in the block's own text, or common in creature names.
  if (nameKey(lead.monster.name) !== nameKey(other.monster.name)) {
    const text = SECTIONS.flatMap((k) =>
      [lead.monster, other.monster].flatMap((m) => m[k].map((a) => a.desc)),
    )
      .join(" ")
      .toLowerCase();
    const real = (n: string) =>
      n
        .toLowerCase()
        .split(/\s+/)
        .filter(
          (w) =>
            NAME_WORDS.has(w) ||
            ENTRY_WORDS.has(w) ||
            new RegExp(`\\b${w.replace(/[^a-z]/g, "")}\\b`).test(text),
        ).length;
    if (real(other.monster.name) > real(lead.monster.name)) {
      fixes.push({
        field: "name",
        message: `Name: ${leadName} read "${lead.monster.name}"; ${otherName} reads "${other.monster.name}", which the block's text and creature names support.`,
      });
      out.name = other.monster.name;
    }
  }
  const dropped = new Set<Flag>();
  const borrowed: Flag[] = [];
  let cleanDiffer = 0;
  // A parse flag means the characters were garbled; a math flag alone means the read
  // was clean but breaks the rules, which can be a misprint the book really has.
  const garbled = (r: Read, g: Group) =>
    r.flags.some((f) => groupOfIssue(f).includes(g.key));
  for (const g of GROUPS) {
    const x = g.get(lead.monster);
    const y = g.get(other.monster);
    if (x === y || y === null) continue;
    const li = touched(lead, g);
    const oi = touched(other, g);
    // AC has no math check: the other read must be one of the values the garbled
    // characters could stand for.
    const cands = li.flatMap((i) => i.candidates ?? []);
    if (g.key === "ac" && cands.length && !cands.includes(y as number))
      continue;
    const leadGarbled = x === null || garbled(lead, g);
    if (leadGarbled && !oi.length) {
      g.take(out, other.monster);
      for (const f of lead.flags)
        if (groupOfIssue(f).includes(g.key)) dropped.add(f);
      fixes.push({
        field: g.fields[0],
        message: `${g.label}: ${leadName} couldn't read this, so the value from ${otherName} was used (it passes every check).`,
      });
    } else if (leadGarbled) {
      if (x === null && oi.length < li.length) {
        g.take(out, other.monster);
        for (const f of lead.flags)
          if (groupOfIssue(f).includes(g.key)) dropped.add(f);
        for (const f of other.flags)
          if (groupOfIssue(f).includes(g.key)) borrowed.push(f);
      }
    } else if (!garbled(other, g) && (!li.length || !oi.length)) {
      const prose = (SECTIONS as readonly string[]).includes(g.key);
      if (prose) {
        // Entries: keep the read that isn't visibly broken, entry by entry.
        const key = g.key as (typeof SECTIONS)[number];
        const pick = proseWinner(lead.monster, other.monster, key);
        if (pick) {
          const changed = sectionKey(pick) !== sectionKey(out[key]);
          out[key] = pick;
          if (key === "legendary_actions" && changed)
            out.legendary_actions_intro =
              out.legendary_actions_intro ??
              other.monster.legendary_actions_intro;
          for (const f of lead.flags)
            if (groupOfIssue(f).includes(g.key)) dropped.add(f);
          if (changed)
            fixes.push({
              field: g.fields[0],
              message: `${g.label}: ${names} differed; the reading that passes its checks was kept for each entry.`,
            });
          continue;
        }
      } else if (!li.length && oi.length) {
        // The leader passes every check and the other read fails one: keep the leader.
        continue;
      } else if (li.length && !oi.length) {
        // Two reads of one page, one passing the math: a misprint would read the same
        // both times, so the passing read is what the page says.
        g.take(out, other.monster);
        for (const f of lead.flags)
          if (groupOfIssue(f).includes(g.key)) dropped.add(f);
        fixes.push({
          field: g.fields[0],
          message: `${g.label}: ${leadName} failed a check here, so the value from ${otherName} was used (it passes every check).`,
        });
        continue;
      }
      if (!prose) cleanDiffer++;
      // Both read cleanly and they differ: only the book can say which is right.
      const from = clone(other.monster);
      conflicts.push({
        field: g.fields[0],
        message: `${g.label}: ${names} disagree.`,
        fixOnly: true,
        choices: [
          { label: describe(g, lead.monster), apply: () => {} },
          { label: describe(g, other.monster), apply: (m) => g.take(m, from) },
        ],
      });
    }
  }
  // A layer that cleanly disagrees on two or more values is text from another
  // printing (some PDFs carry an older edition's text under a newer scan): ignore it.
  if (secondSource === "layer" && cleanDiffer >= 2)
    return {
      monster: clone(a.monster),
      flags: a.flags,
      fixes: a.fixes,
      conflicts: [],
      used: false,
    };
  // When the second read led, say where it replaced what the OCR read.
  if (!ocrLeads)
    for (const g of GROUPS) {
      const v = g.get(out);
      if (v === g.get(a.monster) || v === null) continue;
      if (
        fixes.some((f) => f.field === g.fields[0]) ||
        conflicts.some((c) => c.field === g.fields[0])
      )
        continue;
      fixes.push({
        field: g.fields[0],
        message: `${g.label}: ${first} ${g.get(a.monster) === null || garbled(a, g) ? "couldn't read this" : "failed a check here"}, so the value from ${second} was used (it passes every check).`,
      });
    }
  return {
    monster: out,
    flags: [...lead.flags.filter((f) => !dropped.has(f)), ...borrowed],
    fixes: [...lead.fixes, ...fixes],
    conflicts,
    used: true,
  };
}

const SETTLED_BY_THIRD_READ = new Set<string>([
  "ac",
  "hp",
  "initiative",
  "speed",
  ...ABIL.map(([, k]) => k),
  "saves",
  "skills",
  "senses",
  "cr",
]);

const HEADING =
  /^(actions?|reactions?|bonusactions?|legendaryactions?|lairactions?|traits?|mythicactions?)$/;

/** Signs an entry list was cut wrongly: a heading or a repeat read as an entry, an
 * attack among the traits, or a name run long. Where an entry sits in the other
 * read is no evidence either way. */
function brokenEntries(xs: Ability[], key: (typeof SECTIONS)[number]): number {
  const seen = new Set<string>();
  let n = 0;
  for (const a of xs) {
    const k = nameKey(a.name);
    if (
      HEADING.test(k) ||
      seen.has(k) ||
      a.name.length > 50 ||
      // Attacks are never traits: a trait list holding one ran past a missed heading.
      (key === "special_abilities" &&
        (k === "multiattack" ||
          /^(melee|ranged)( weapon| spell)? attack/i.test(a.desc)))
    )
      n++;
    seen.add(k);
  }
  return n;
}

/** Problems inside one entry's text: averages that don't match their dice, and
 * characters OCR leaves behind. */
function entryTrouble(desc: string): number {
  let n = 0;
  for (const m of desc.matchAll(
    /\b(\d+) \((\d+)d(\d+)(?: ?([+-]) ?(\d+))?\)/g,
  )) {
    const avg = Math.floor(
      (+m[2] * (+m[3] + 1)) / 2 + (m[4] === "-" ? -1 : 1) * +(m[5] ?? 0),
    );
    if (avg !== +m[1]) n += 2;
  }
  n += (desc.match(/[#|~^{}<>\\]|\b\d+[a-ce-z]\w*|\b[a-z]+\d[a-z]*\b/gi) ?? [])
    .length;
  return n;
}

/**
 * One section from two reads, without asking: the read whose entries aren't visibly
 * broken, and where both have the same entries, the cleaner text of each. Null when
 * neither read is clearly better.
 */
function proseWinner(
  a: Monster,
  b: Monster,
  key: (typeof SECTIONS)[number],
): Ability[] | null {
  const xs = a[key];
  const ys = b[key];
  const sameNames =
    xs.length === ys.length &&
    xs.every((x, i) => nameKey(x.name) === nameKey(ys[i].name));
  if (!sameNames) {
    const ba = brokenEntries(xs, key);
    const bb = brokenEntries(ys, key);
    if (ba === bb) return null;
    return structuredClone(ba < bb ? xs : ys);
  }
  const out: Ability[] = [];
  for (let i = 0; i < xs.length; i++) {
    const nx = (xs[i].desc.match(/\d+/g) ?? []).join(" ");
    const ny = (ys[i].desc.match(/\d+/g) ?? []).join(" ");
    const tx = entryTrouble(xs[i].desc);
    const ty = entryTrouble(ys[i].desc);
    // Different numbers need one read to be visibly worse; wording alone doesn't.
    if (nx !== ny && tx === ty) return null;
    out.push(structuredClone(ty < tx ? ys[i] : xs[i]));
  }
  return out;
}

function describe(g: Group, m: Monster): string {
  if (SECTIONS.includes(g.key as (typeof SECTIONS)[number]))
    return (
      (m[g.key as (typeof SECTIONS)[number]] as Ability[])
        .map((a) => a.name)
        .join(", ") || "(none)"
    );
  if (g.key === "hp") return `HP ${m.hit_points} (${m.hit_dice})`;
  if (g.key === "cr") return `CR ${m.challenge_rating}, ${m.xp} XP`;
  // "walk 30 ft., swim 20 ft." rather than raw keys.
  const dict = (o: Record<string, unknown>) =>
    Object.entries(o)
      .map(([k, v]) => `${k.replace(/_/g, " ")} ${v}`)
      .join(", ") || "(none)";
  if (g.key === "speed") return dict(m.speed);
  if (g.key === "senses") return dict(m.senses);
  if (g.key === "saves") return dict(m.saving_throws);
  if (g.key === "skills") return dict(m.skills);
  const v = g.get(m);
  return v === null ? "(none)" : `${g.label} ${v}`;
}

const HIT_DIE: Record<string, number> = {
  tiny: 4,
  small: 6,
  medium: 8,
  large: 10,
  huge: 12,
  gargantuan: 20,
};

/** Fixes the math proves: each needs two readings that agree with each other. */
function autofix(
  m: Monster,
  flags: Flag[],
): { fixes: Fix[]; resolved: Set<Flag> } {
  const fixes: Fix[] = [];
  const resolved = new Set<Flag>();
  const mod = (k: ScoreKey) =>
    m[k] === null ? null : abilityMod(m[k] as number);
  const add = (field: string, message: string) =>
    fixes.push({ field, message });

  // Only values OCR couldn't read are filled in. A value read cleanly that breaks the
  // math stays flagged with the math's answer as a button: books have misprints
  // (Archmage prints 8,000 XP at CR 12), and the book is what gets saved.

  // CR, XP and PB: two that agree fill the third.
  const cr = m.challenge_rating;
  if (cr !== null && XP_BY_CR[String(cr)] !== undefined) {
    const xp = XP_BY_CR[String(cr)];
    const xpOk = m.xp !== null && (m.xp === xp || (cr === 0 && m.xp === 0));
    const pbOk = m.proficiency_bonus === proficiencyForCr(cr);
    if (xpOk && m.proficiency_bonus === null && m.format !== "2014") {
      add(
        "proficiency_bonus",
        `PB filled in as ${sign(proficiencyForCr(cr))}: it was unreadable, and CR ${cr} and ${(m.xp as number).toLocaleString("en-US")} XP agree on it.`,
      );
      m.proficiency_bonus = proficiencyForCr(cr);
    } else if (pbOk && m.xp === null) {
      add(
        "xp",
        `XP filled in as ${xp.toLocaleString("en-US")}: it was unreadable, and CR ${cr} and PB ${sign(m.proficiency_bonus as number)} agree on it.`,
      );
      m.xp = xp;
    }
  } else if (cr === null && m.xp !== null && m.proficiency_bonus !== null) {
    const fits = Object.entries(XP_BY_CR).filter(
      ([c, x]) =>
        x === m.xp && proficiencyForCr(Number(c)) === m.proficiency_bonus,
    );
    if (fits.length === 1) {
      m.challenge_rating = Number(fits[0][0]);
      add(
        "challenge_rating",
        `CR filled in as ${fits[0][0]}: it was unreadable, and ${m.xp.toLocaleString("en-US")} XP and PB ${sign(m.proficiency_bonus)} agree on it.`,
      );
      for (const f of flags)
        if (f.field === "challenge_rating") resolved.add(f);
    }
  }

  // The name: rules text names the creature ("the eidolon"). A name word that never
  // appears there, when one word in the text is a single letter off it, is that word.
  {
    const text = SECTIONS.flatMap((k) => m[k].map((a) => a.desc))
      .join(" ")
      .toLowerCase();
    const counts = new Map<string, number>();
    // Only words the text uses for the creature itself: "the eidolon", "the dragon's".
    for (const [, w] of text.matchAll(/\bthe ([a-z]{4,})\b/g))
      counts.set(w, (counts.get(w) ?? 0) + 1);
    const words = m.name.split(" ");
    let changed = false;
    const fixedWords = words.map((w) => {
      const lw = w.toLowerCase();
      if (!/^[a-z]{4,}$/.test(lw) || counts.has(lw) || text.includes(lw))
        return w;
      const near = [...counts].filter(
        ([t, n]) =>
          n >= 2 && t.length === lw.length && editDistance(t, lw) === 1,
      );
      if (near.length !== 1) return w;
      changed = true;
      return near[0][0][0].toUpperCase() + near[0][0].slice(1);
    });
    if (changed) {
      const to = fixedWords.join(" ");
      add(
        "name",
        `Name read as "${m.name}" corrected to "${to}": the block's own text spells it that way.`,
      );
      m.name = to;
    }
  }

  // 2014 books don't print PB; the rules take it from CR.
  if (
    m.format === "2014" &&
    m.proficiency_bonus === null &&
    m.challenge_rating !== null
  )
    m.proficiency_bonus = proficiencyForCr(m.challenge_rating);

  // HP and hit dice: dice that fit the size and CON give an unreadable HP; HP, size and
  // CON give unreadable dice when only one dice count works.
  const die = HIT_DIE[m.size.split(" ")[0].toLowerCase()];
  const con = mod("constitution");
  const hd = m.hit_dice.match(/^(\d+)d(\d+)(?:([+\-–])(\d+))?$/);
  if (hd && die && con !== null && m.hit_points === null) {
    const n = Number(hd[1]);
    const bonus = hd[3] ? (hd[3] === "+" ? 1 : -1) * Number(hd[4]) : 0;
    if (Number(hd[2]) === die && bonus === n * con) {
      const avg = diceAverage(n, die, bonus);
      add(
        "hit_points",
        `HP filled in as ${avg}: it was unreadable, and the hit dice ${m.hit_dice} fit the size and CON.`,
      );
      m.hit_points = avg;
      for (const f of flags) if (f.field === "hit_points") resolved.add(f);
    }
  } else if (!hd && m.hit_points !== null && die && con !== null) {
    const ns = Array.from({ length: 60 }, (_, k) => k + 1).filter(
      (n) => diceAverage(n, die, n * con) === m.hit_points,
    );
    if (ns.length === 1) {
      const n = ns[0];
      const b = n * con;
      const dice = `${n}d${die}${b ? (b > 0 ? "+" : "-") + Math.abs(b) : ""}`;
      add(
        "hit_dice",
        `Hit dice filled in as ${dice}: ${m.hit_dice ? `"${m.hit_dice}" was unreadable` : "they were unreadable"}, and only ${dice} gives HP ${m.hit_points} for this size and CON.`,
      );
      m.hit_dice = dice;
    }
  }
  const pb =
    m.challenge_rating !== null
      ? proficiencyForCr(m.challenge_rating)
      : m.proficiency_bonus;

  // Passive Perception is 10 + Perception, when the Perception bonus itself checks out.
  const wis = mod("wisdom");
  if (wis !== null && pb !== null) {
    const p = m.skills.perception;
    const percOk = p === undefined || [pb, 2 * pb].includes(p - wis);
    const want = 10 + (p ?? wis);
    // Only fills a missing value: a printed one that disagrees stays flagged, since the
    // Perception bonus could be the misread one.
    if (
      p !== undefined &&
      percOk &&
      typeof m.senses.passive_perception !== "number"
    ) {
      const was = m.senses.passive_perception;
      void was;
      add(
        "senses",
        `Passive Perception set to ${want}: 10 + Perception ${sign(p)} (it was unreadable).`,
      );
      m.senses.passive_perception = want;
    }
  }

  // Creature type: a fixed list, so a misread with one close match has only one answer.
  // Words after it other than "(tags)" are OCR debris ("dragon n", "fey ey").
  const t = m.type
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .match(/^([a-z]+)\s*(\([^)]*\))?\s*(.*)$/);
  if (t && !/^swarm\b/.test(m.type)) {
    const near = TYPES.includes(t[1])
      ? [t[1]]
      : TYPES.filter(
          (x) =>
            editDistanceLimited(x, t[1]) <=
            Math.max(2, Math.floor(x.length / 3)),
        );
    const fixed = near.length === 1 ? near[0] + (t[2] ? ` ${t[2]}` : "") : null;
    if (fixed && fixed !== m.type && (!t[3] || !/[a-z]{4}/.test(t[3]))) {
      add(
        "type",
        `Type "${m.type}" set to "${fixed}": creature types come from a fixed list.`,
      );
      m.type = fixed;
      for (const f of flags) if (f.field === "type") resolved.add(f);
    }
  }
  return { fixes, resolved };
}

const TYPES = [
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
];

function editDistanceLimited(a: string, b: string): number {
  const d = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    let prev = d[0];
    d[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const t = d[j];
      d[j] = Math.min(
        d[j] + 1,
        d[j - 1] + 1,
        prev + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
      prev = t;
    }
  }
  return d[b.length];
}

/** One-tap answers for issues whose right value is one of a few candidates. */
function choicesFor(i: Issue, m: Monster): Choice[] | undefined {
  const pb =
    m.challenge_rating !== null
      ? proficiencyForCr(m.challenge_rating)
      : m.proficiency_bonus;
  const scoreOf = (abbr: string) => {
    const k = ABIL.find(([a]) => a === abbr.toLowerCase())?.[1];
    return k
      ? { key: k, mod: m[k] === null ? null : abilityMod(m[k] as number) }
      : null;
  };
  let r: RegExpMatchArray | null;
  if (i.candidates?.length && i.field === "armor_class")
    return i.candidates.map((v) => ({
      label: `AC ${v}`,
      apply: (x) => (x.armor_class = [{ value: v }]),
    }));
  if (
    (r = i.message.match(
      /^(STR|DEX|CON|INT|WIS|CHA) score is unclear.*allows ([\d, or]+)\./,
    ))
  ) {
    const k = scoreOf(r[1])!.key;
    return (r[2].match(/\d+/g) ?? []).map(Number).map((v) => ({
      label: `${r![1]} ${v}`,
      apply: (x) => (x[k] = v),
    }));
  }
  if (
    (r = i.message.match(
      /^(STR|DEX|CON|INT|WIS|CHA) save is (?:unclear|missing)/,
    )) &&
    pb !== null
  ) {
    const s = scoreOf(r[1]);
    if (s?.mod === null || !s) return undefined;
    const abbr = r[1].toLowerCase() as Abbr;
    const base = s.mod;
    return [
      {
        label: `${r[1]} save ${sign(base)} (not proficient)`,
        apply: (x) => void delete x.saving_throws[abbr],
      },
      {
        label: `${r[1]} save ${sign(base + pb)} (proficient)`,
        apply: (x) => (x.saving_throws[abbr] = base + pb),
      },
    ];
  }
  if (
    (r = i.message.match(
      /^(STR|DEX|CON|INT|WIS|CHA) save ([+-]\d+) doesn't fit/,
    )) &&
    pb !== null
  ) {
    const s = scoreOf(r[1]);
    if (!s || s.mod === null) return undefined;
    const abbr = r[1].toLowerCase() as Abbr;
    const v = s.mod + pb;
    return [
      {
        label: `${r[1]} save ${sign(v)}`,
        apply: (x) => (x.saving_throws[abbr] = v),
      },
    ];
  }
  if (
    (r = i.message.match(
      /^(.+?) ([+-]\d+) doesn't fit (STR|DEX|CON|INT|WIS|CHA) ([+-]\d+) and PB ([+-]\d+)/,
    )) &&
    i.field === "skills"
  ) {
    const skill = r[1];
    const base = Number(r[4]);
    const p = Number(r[5]);
    return [base + p, base + 2 * p].map((v) => ({
      label: `${skill} ${sign(v)}`,
      apply: (x) => (x.skills[skill] = v),
    }));
  }
  if (
    (r = i.message.match(
      /^(.+?): (\d+) \((\d+)d(\d+)\s*(?:([+-])\s*(\d+))?\) should average (\d+), not (\d+)/,
    ))
  ) {
    const [, name, , , , , , want, got] = r;
    return [
      {
        label: `${name}: ${want}`,
        apply: (x) => {
          for (const s of SECTIONS)
            for (const e of x[s])
              if (e.name === name)
                e.desc = e.desc.replace(
                  new RegExp(`\\b${got}(\\s*\\(${r![3]}d${r![4]})`),
                  `${want}$1`,
                );
        },
      },
    ];
  }
  if ((r = i.message.match(/^\S+ averages (\d+), but HP says \d+/)))
    return [
      { label: `HP ${r[1]}`, apply: (x) => (x.hit_points = Number(r![1])) },
    ];
  if (
    (r = i.message.match(
      /^Initiative ([+-]\d+) should come with a score of (\d+)/,
    ))
  )
    return [
      {
        label: `Initiative ${r[1]} (${r[2]})`,
        apply: (x) => x.initiative && (x.initiative.score = Number(r![2])),
      },
    ];
  if ((r = i.message.match(/^Passive Perception should be (\d+)/)))
    return [
      {
        label: `Passive Perception ${r[1]}`,
        apply: (x) => (x.senses.passive_perception = Number(r![1])),
      },
    ];
  if ((r = i.message.match(/^CR [\d.]+ is worth ([\d,]+) XP/)))
    return [
      {
        label: `${r[1]} XP`,
        apply: (x) => (x.xp = Number(r![1].replace(/,/g, ""))),
      },
    ];
  if ((r = i.message.match(/^CR [\d.]+ has PB ([+-]\d+)/)))
    return [
      {
        label: `PB ${r[1]}`,
        apply: (x) => (x.proficiency_bonus = Number(r![1])),
      },
    ];
  if (
    (r = i.message.match(
      /^Name "(.+)" isn't in your books or the SRD\. Did OCR misread "(.+)"\?/,
    ))
  )
    return [{ label: r[2], apply: (x) => (x.name = r![2]) }];
  if ((r = i.message.match(/^"(.+)": is "(\w+)" a misread of "(\w+)"\?/))) {
    const [, entry, bad, good] = r;
    return [
      {
        label: entry.replace(bad, good),
        apply: (x) => {
          for (const s of SECTIONS)
            for (const e of x[s])
              if (e.name === entry) e.name = entry.replace(bad, good);
        },
      },
    ];
  }
  return undefined;
}

/**
 * The full review of one selection. `layerText` is the PDF text layer inside the same
 * selection, if the PDF has one. `chosen` maps an issue message to the choice the DM
 * tapped; a choice is applied only while its issue is still there.
 */
export function review(
  text: string,
  opts: {
    layerText?: string;
    /** Where layerText came from: the PDF's text layer, or a second OCR pass. */
    secondSource?: "layer" | "ocr";
    /** A sharper OCR pass, merged in last for what the first two reads left unsure. */
    sharpText?: string;
    /** The same creature as another source prints it (the SRD), when there is one. */
    reference?: Reference | null;
    knownNames?: string[];
    chosen?: Record<string, number>;
  } = {},
): Review {
  const known = opts.knownNames ?? [];
  const a = read(text, known);
  let monster = clone(a.monster);
  let flags = a.flags;
  let fixes: Fix[] = [...a.fixes];
  let conflicts: ReviewIssue[] = [];
  let usedLayer = false;
  if (opts.layerText?.trim()) {
    const b = read(opts.layerText, known);
    const mg = merge(a, b, opts.secondSource ?? "layer");
    monster = mg.monster;
    flags = mg.flags;
    fixes = mg.fixes;
    conflicts = mg.conflicts;
    usedLayer = mg.used;
  }
  if (opts.sharpText?.trim()) {
    const c = read(opts.sharpText, known);
    // Two reads that disagreed: a third read settles it when it matches one of them.
    conflicts = conflicts.filter((k) => {
      const g = GROUPS.find((x) => x.fields[0] === k.field);
      // Only numbers: two OCR passes share their mistakes in entries and word lists
      // (both drop the same entry), so a match there proves nothing.
      if (!g || !k.choices || !SETTLED_BY_THIRD_READ.has(g.key)) return true;
      const v = g.get(c.monster);
      if (v === null) return true;
      const alt = clone(monster);
      k.choices[1].apply(alt);
      const agreeLead = v === g.get(monster);
      const agreeAlt = v === g.get(alt);
      if (agreeLead === agreeAlt) return true;
      if (agreeAlt) monster = alt;
      fixes = [
        ...fixes,
        {
          field: k.field,
          message: `${g.label}: the first two reads disagreed; a sharper third read matches "${k.choices[agreeAlt ? 1 : 0].label}", so that was used.`,
        },
      ];
      return false;
    });
    const lead: Read = {
      monster,
      flags,
      issues: [...flags, ...checkStatBlock(monster, known)],
      warnings: a.warnings,
      fixes,
    };
    const mg = merge(lead, c, "ocr");
    if (mg.used) {
      monster = mg.monster;
      flags = mg.flags;
      fixes = mg.fixes;
      // A conflict the sharp read settles is no longer one.
      conflicts = [
        ...conflicts.filter(
          (c) =>
            !mg.fixes.some((f) => f.field === c.field) &&
            !mg.conflicts.some((d) => d.field === c.field),
        ),
        ...mg.conflicts,
      ];
    }
  }
  const af = autofix(monster, flags);
  fixes = [...fixes, ...af.fixes];
  flags = flags.filter((f) => !af.resolved.has(f));

  const build = (m: Monster, fl: Flag[]): ReviewIssue[] => {
    // A check that only says a value is missing repeats the read's own flag on that
    // field ("AC is unreadable"), which carries the choices: show that one alone.
    const flagged = new Set(fl.map((f) => f.field));
    const checks = checkStatBlock(m, known).filter(
      (i) =>
        !(
          flagged.has(i.field) &&
          /is missing|doesn't match its modifier/.test(i.message)
        ),
    );
    return [
      ...conflicts,
      ...[...fl, ...checks].map((i) => ({
        ...i,
        choices: choicesFor(i, m),
      })),
    ];
  };
  let issues = build(monster, flags);

  // Another printing of the creature: it picks among a garbled value's candidates,
  // offers its value where the read has none, and (same edition) questions a clean
  // value it disagrees with.
  const ref = opts.reference;
  if (ref && nameKey(ref.name) === nameKey(monster.name)) {
    const settled = new Set<string>();
    for (const i of issues) {
      if (!i.choices?.length) continue;
      const rf = REFERENCE_FIELDS.find((f) => f.issueFields.includes(i.field));
      const want = rf ? ref[rf.field] : null;
      if (!rf || want === null) continue;
      const hits = i.choices.filter((c) => {
        const x = clone(monster);
        c.apply(x);
        return rf.get(x) === want;
      });
      // Only when the reference picks one of the read's own candidates.
      if (hits.length !== 1 || i.choices.length < 2) continue;
      hits[0].apply(monster);
      settled.add(i.message);
      fixes.push({
        field: i.field,
        message: `${rf.label}: the page reads as one of ${i.choices.map((c) => c.label).join(", ")}; ${ref.source} prints ${hits[0].label} for ${ref.name}, so that was used.`,
      });
    }
    if (settled.size) {
      conflicts = conflicts.filter((c) => !settled.has(c.message));
      flags = flags.filter((f) => !settled.has(f.message));
      issues = build(monster, flags);
    }
    for (const rf of REFERENCE_FIELDS) {
      const want = ref[rf.field];
      if (want === null || want === undefined) continue;
      const have = rf.get(monster);
      const mine = issues.filter((i) => rf.issueFields.includes(i.field));
      const set = (m: Monster) => rf.set(m, want as number | string);
      if (have === null && mine.length) {
        // Nothing read: the other printing's value, one tap away.
        for (const i of mine)
          if (!i.choices?.length)
            i.choices = [
              { label: `${rf.label} ${want} (${ref.source})`, apply: set },
            ];
      } else if (
        have !== null &&
        have !== want &&
        !mine.length &&
        ref.edition === "2024" &&
        monster.format !== "2014" &&
        !monster.summoned
      ) {
        issues.push({
          field: rf.issueFields[0],
          message: `${rf.label}: this block reads ${have}, but ${ref.source} prints ${want} for ${ref.name}. Check the page.`,
          choices: [
            { label: `${rf.label} ${have} (as read)`, apply: () => {} },
            { label: `${rf.label} ${want} (${ref.source})`, apply: set },
          ],
        });
      }
    }
  }

  // The DM's taps: apply each chosen value, then check again.
  const chosen = opts.chosen ?? {};
  const taken = issues.filter(
    (i) => chosen[i.message] !== undefined && i.choices?.[chosen[i.message]],
  );
  if (taken.length) {
    monster = clone(monster);
    for (const i of taken) i.choices![chosen[i.message]].apply(monster);
    const takenMsgs = new Set(taken.map((i) => i.message));
    conflicts = conflicts.filter((c) => !takenMsgs.has(c.message));
    flags = flags.filter((f) => !takenMsgs.has(f.message));
    issues = build(monster, flags);
    fixes = [
      ...fixes,
      ...taken.map((i) => ({
        field: i.field,
        message: `You picked "${i.choices![chosen[i.message]].label}" for: ${i.message}`,
      })),
    ];
  }
  return { monster, fixes, issues, warnings: a.warnings, usedLayer };
}
