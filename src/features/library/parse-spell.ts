// Spell entries (T-12.09.13): text read from a book page, as a spell in the SRD's shape,
// with every field checked against the few forms the rules allow. Both layouts:
//   2024: "Level 3 Evocation (Sorcerer, Wizard)" / "Evocation Cantrip (Wizard)"
//   2014: "3rd-level evocation (ritual)" / "Evocation cantrip"
// Pure, so the review screen and the accuracy benchmark run the same steps.

import { cleanLine, editDistance, fixDigitLetters } from "./parse-statblock";

export type Spell = {
  name: string;
  level: number | null;
  school: string;
  classes: string[];
  casting_time: string;
  ritual: boolean;
  range: string;
  components: string[];
  material: string;
  duration: string;
  concentration: boolean;
  description: string;
  higher_level: string;
};

export type SpellIssue = {
  field: keyof Spell | "block";
  message: string;
  /** Must be fixed in the text; a tick can't clear it. */
  fixOnly?: boolean;
  choices?: { label: string; apply: (s: Spell) => void }[];
};

export const SCHOOLS = [
  "abjuration",
  "conjuration",
  "divination",
  "enchantment",
  "evocation",
  "illusion",
  "necromancy",
  "transmutation",
];

export const SPELL_CLASSES = [
  "artificer",
  "bard",
  "cleric",
  "druid",
  "paladin",
  "ranger",
  "sorcerer",
  "warlock",
  "wizard",
];

const titleCase = (s: string) =>
  // No capital after an apostrophe: "Bigby's", not "Bigby'S".
  s.toLowerCase().replace(/(?<![a-z'])[a-z]/g, (c) => c.toUpperCase());

/** The closest word from a fixed list, if it is near enough to be a misread of it. */
function closest(word: string, list: string[]): string | null {
  const w = word.toLowerCase().replace(/[^a-z]/g, "");
  if (!w) return null;
  if (list.includes(w)) return w;
  let best: string | null = null;
  let bestD = Infinity;
  let ties = 0;
  for (const x of list) {
    const d = editDistance(w, x);
    if (d < bestD) [best, bestD, ties] = [x, d, 0];
    else if (d === bestD) ties++;
  }
  return best && ties === 0 && bestD <= Math.max(1, Math.floor(w.length / 4))
    ? best
    : null;
}

const ORD = /^([\dlI])\s*(?:st|nd|rd|th|s[tl]|n[dcl]|r[dcl]|t[hn])\b/i;
const LABELS: [RegExp, keyof Spell][] = [
  [/^Casting\s*Time\s*[:;]?\s*/i, "casting_time"],
  [/^Range\s*[:;]?\s*/i, "range"],
  [/^Components?\s*[:;]?\s*/i, "components"],
  [/^Duration\s*[:;]?\s*/i, "duration"],
  // The D of "Duration" read as a P or lowercase letter, with its colon still there.
  [/^[a-z]?uration\s*[:;]\s*/i, "duration"],
];
const HIGHER =
  /^(Using a Higher[- ]Level Spell ?Slot|At Higher Levels|Cantrip Upgrade)\s*[.:]\s*/i;

/** A spell's level and school line, as it opens an entry (not "Cantrip Upgrade."). */
export function isLevelLine(l: string): boolean {
  // Text layers split words ("En chan t men t"), so the spaces go before matching.
  const c = l.replace(/\s+/g, "");
  const m =
    c.match(/^Level[\dlI]([A-Za-z]{5,}?)(?:\(|$)/i) ??
    c.match(/^([A-Za-z]{5,}?)cantrip(?:\(|$)/i) ??
    c.match(/^[\dlI]\w{0,2}-?level([A-Za-z]{5,}?)(?:\(|$)/i);
  return !!m && closest(m[1], SCHOOLS) !== null;
}
/** A line that can be a spell's name: short, no sentence end, not a field label. */
export const isNameLine = (l: string) =>
  l.length <= 40 &&
  /[A-Za-z]{2}/.test(l) &&
  !/[.:;,]$/.test(l) &&
  !LABELS.some(([re]) => re.test(l)) &&
  !HIGHER.test(l);

/** Where the next spell starts in a run of lines: a name line over a level line. */
function nextSpellAt(lines: string[], from: number): number {
  for (let j = from; j + 1 < lines.length; j++)
    if (isNameLine(lines[j]) && isLevelLine(lines[j + 1])) return j;
  return -1;
}

/** A page's (or column's) text cut into one chunk per spell; text before the first
 * spell is dropped. */
export function splitSpells(raw: string): string[] {
  const lines = raw.split(/\r?\n/).filter((l) => l.trim());
  const starts: number[] = [];
  for (let j = 0; (j = nextSpellAt(lines, j)) >= 0; j += 2) starts.push(j);
  return starts.map((a, k) =>
    lines.slice(a, starts[k + 1] ?? lines.length).join("\n"),
  );
}

/** A die the OCR garbled where the rules want one ("increases by 148 for each",
 * "takes 3:0 Fire damage"). Each is fixed from another read of the same words, or
 * from the glyph when only one die fits; the rest are left for the DM. */
const DIE_SLOT =
  /\b(increases? by|takes?|deals?|regains?|extra|plus|additional)\s+([^\s(]+?)(?=\s+(?:[A-Z][a-z]+\s+damage|damage|Hit Points|hit points|for each|temporary))/g;
const isDie = (t: string) => /^\d+d\d+$/.test(t);
const plainNumber = (t: string) => /^\d+$/.test(t) && Number(t) < 100;
export function fixDice(
  text: string,
  others: string[] = [],
): { text: string; fixed: string[]; unsure: string[] } {
  const fixed: string[] = [];
  const unsure: string[] = [];
  const out = text.replace(
    DIE_SLOT,
    (all, verb: string, tok: string, at: number) => {
      // Only a token with a digit in it, or a die with letters for digits ("ldlO").
      const asDigits = tok.replace(/[lI|]/g, "1").replace(/[Oo]/g, "0");
      if (isDie(tok) || plainNumber(tok)) return all;
      if (!/\d/.test(tok) && !isDie(asDigits)) return all;
      if (isDie(asDigits)) {
        fixed.push(`"${tok}" read as ${asDigits}`);
        return `${verb} ${asDigits}`;
      }
      // The same few words before it in another read.
      const before = text
        .slice(Math.max(0, at - 30), at)
        .split(/\s+/)
        .slice(-3)
        .join(" ")
        .trim();
      for (const o of others) {
        const probe = `${before} ${verb} `.trimStart();
        const i = o.indexOf(probe);
        if (i < 0) continue;
        const t = o.slice(i + probe.length).split(/\s/)[0];
        if (isDie(t)) {
          fixed.push(`"${tok}" read as ${t} (another read of the page)`);
          return `${verb} ${t}`;
        }
      }
      // The d read as a digit or mark: "148" is 1d8.
      const m = tok.match(/^(\d{1,2}?)[4a-z:;.,'’]?(4|6|8|10|12|20)$/);
      if (m && tok.length === m[1].length + 1 + m[2].length) {
        const die = `${m[1]}d${m[2]}`;
        fixed.push(`"${tok}" read as ${die}`);
        return `${verb} ${die}`;
      }
      unsure.push(tok);
      return all;
    },
  );
  return { text: out, fixed, unsure };
}

/** The name line without OCR debris. Split small capitals ("ACID SP LASH") are
 * rejoined against the known spell names in review. */
function joinName(line: string): string {
  return (
    line
      .replace(/[^A-Za-z' /-]/g, " ")
      // A possessive read as "Mordenkainen''S" or "Tasha' S".
      .replace(/\s*'+\s*([sS])\b/g, "'$1")
      .replace(/\s+/g, " ")
      .trim()
  );
}

export function parseSpell(raw: string): {
  spell: Spell;
  flags: SpellIssue[];
} {
  const flags: SpellIssue[] = [];
  const lines = raw
    .split(/\r?\n/)
    .map((l) => cleanLine(l, false))
    .filter(Boolean);
  const s: Spell = {
    name: "",
    level: null,
    school: "",
    classes: [],
    casting_time: "",
    ritual: false,
    range: "",
    components: [],
    material: "",
    duration: "",
    concentration: false,
    description: "",
    higher_level: "",
  };
  // The level line names the level, school and classes; the name is the line above.
  const li = lines.findIndex(
    (l, i) =>
      i < 4 &&
      (/^Level\s*[\dlI]\b/i.test(l) ||
        /\bcantrip\b/i.test(l) ||
        ORD.test(l) ||
        /^[\dlI]\s*\w{0,2}[- ]level\b/i.test(l)),
  );
  if (li < 0) {
    flags.push({
      field: "level",
      message: "The level and school line wasn't found.",
      fixOnly: true,
    });
  }
  const nameLine = li > 0 ? lines.slice(0, li).join(" ") : (lines[0] ?? "");
  s.name = titleCase(joinName(nameLine));
  // The class list can wrap onto the next line while its bracket is open.
  let lineEnd = li;
  if (li >= 0) {
    let l = lines[li];
    while (
      l.split("(").length > l.split(")").length &&
      lineEnd + 1 < lines.length &&
      !LABELS.some(([re]) => re.test(lines[lineEnd + 1])) &&
      lineEnd < li + 2
    )
      l += " " + lines[++lineEnd];
    let m: RegExpMatchArray | null;
    let schoolWord = "";
    let classText = "";
    if ((m = l.match(/^Level\s*([\dlI])\s+([^(]+?)\s*(?:\((.*)\)?)?$/i))) {
      s.level = Number(m[1].replace(/[lI]/, "1"));
      schoolWord = m[2];
      classText = m[3] ?? "";
    } else if ((m = l.match(/^([^(]+?)\s*cantrip\s*(?:\((.*)\)?)?$/i))) {
      s.level = 0;
      schoolWord = m[1];
      classText = m[2] ?? "";
    } else if (
      (m = l.match(/^([\dlI])\s*\w{0,2}[- ]level\s+([^(]+?)\s*(\(ritual\))?$/i))
    ) {
      s.level = Number(m[1].replace(/[lI]/, "1"));
      schoolWord = m[2];
      if (m[3]) s.ritual = true;
    }
    if (s.level === null || s.level > 9)
      flags.push({
        field: "level",
        message: `Spell level is unreadable ("${l.slice(0, 40)}").`,
        fixOnly: true,
      });
    const school = closest(schoolWord.replace(/\s+/g, ""), SCHOOLS);
    if (school) s.school = titleCase(school);
    else
      flags.push({
        field: "school",
        message: `School "${schoolWord}" isn't a school of magic.`,
        fixOnly: true,
      });
    if (/ritual/i.test(classText)) s.ritual = true;
    for (const c of classText.replace(/ritual/gi, "").split(/[,;]/)) {
      if (!c.trim()) continue;
      const k = closest(c, SPELL_CLASSES);
      if (k) s.classes.push(titleCase(k));
      else
        flags.push({
          field: "classes",
          message: `"${c.trim()}" isn't a spellcasting class.`,
        });
    }
  }

  // Labelled fields. Components can wrap while its brackets are open; the description
  // starts on the line after Duration.
  let cur: keyof Spell | null = null;
  const got: Partial<Record<keyof Spell, string>> = {};
  let bodyFrom = -1;
  for (let i = lineEnd + 1; i < lines.length; i++) {
    const l = lines[i];
    const lab = LABELS.find(([re]) => re.test(l));
    if (lab) {
      cur = lab[1];
      got[cur] = l.replace(lab[0], "");
      continue;
    }
    const c = got.components ?? "";
    if (cur === "components" && c.split("(").length > c.split(")").length) {
      got.components = c + " " + l;
      continue;
    }
    if (cur === "duration" || (cur && i > lineEnd + 8)) {
      bodyFrom = i;
      break;
    }
    if (cur) got[cur] += " " + l;
  }
  let body = bodyFrom >= 0 ? lines.slice(bodyFrom) : [];
  const next = nextSpellAt(body, 0);
  if (next >= 0) {
    flags.push({
      field: "block",
      message: `Another spell (${titleCase(joinName(body[next]))}) starts after this one; only the first was read.`,
    });
    body = body.slice(0, next);
  }

  // A word split at the line end ("immedi- ately", OCR also reads the hyphen as a dot).
  s.casting_time = fixDigitLetters(got.casting_time ?? "")
    .replace(/([a-z])[-.] ([a-z])/g, "$1$2")
    .trim();
  if (/\bor Ritual\b/i.test(s.casting_time)) {
    s.ritual = true;
    s.casting_time = s.casting_time.replace(/\s*\bor Ritual\b/i, "").trim();
  }
  // "l O feet", "1 2O feet": digits OCR split or read as letters, before the unit.
  s.range = (got.range ?? "")
    .replace(/^([\dlIOo ,]+)(?=\s*(?:feet|foot|miles?)\b)/i, (n) =>
      n
        .replace(/[lI]/g, "1")
        .replace(/[Oo]/g, "0")
        .replace(/\s+/g, "")
        .concat(" "),
    )
    .replace(/\s+/g, " ")
    .trim();
  const comp = (got.components ?? "").trim();
  const mat = comp.match(/\((.*)\)?\s*$/);
  s.material = mat ? fixDigitLetters(mat[1].replace(/\)$/, "")).trim() : "";
  s.components = [
    ...new Set(
      (comp.replace(/\(.*$/, "").match(/\b[VSM]\b/g) ?? []) as string[],
    ),
  ];
  s.duration = fixDigitLetters(got.duration ?? "")
    .replace(/^Concentration\s*,?\s*up/i, "Concentration, up")
    .trim();
  s.concentration = /^Concentration/i.test(s.duration);

  // Description, and the paragraph on casting at higher levels.
  const paras: string[] = [];
  let higher = "";
  for (const l of body) {
    if (HIGHER.test(l)) {
      higher = l;
      continue;
    }
    if (higher) higher += " " + l;
    else paras.push(l);
  }
  const join = (ls: string[]) =>
    ls
      .join(" ")
      .replace(/(\w)- (\w)/g, "$1$2")
      // A die split at the line end ("1d" / "10").
      .replace(/\b(\d+d) (\d+)\b/g, "$1$2")
      .replace(/\s+/g, " ")
      .trim();
  // "O Hit Points", "a O-foot": a zero read as the letter.
  const zero = (t: string) =>
    t.replace(
      /(^|\s)O(?=(\s+(Hit Points|hit points|feet|foot)\b|-foot\b))/g,
      "$10",
    );
  s.description = zero(fixDigitLetters(join(paras)));
  s.higher_level = zero(fixDigitLetters(join(higher ? [higher] : [])));
  return { spell: s, flags };
}

const CAST =
  /^(Action|Bonus Action|Reaction|\d+ (minute|minutes|hour|hours)|1 action|1 bonus action|1 reaction)(, .*)?$/i;
const RANGE =
  /^(Self|Touch|Sight|Unlimited|Special|\d[\d,]* (feet|foot|miles?)|Self \(.+\))$/i;
const DURATION =
  /^(Instantaneous|Special|Until dispelled( or triggered)?|(Concentration, up to |Up to )?\d+ (round|rounds|minute|minutes|hour|hours|day|days)|Concentration, up to 1 minute)$/i;

/** Every check a spell entry can be held to. */
export function checkSpell(s: Spell, knownNames: string[] = []): SpellIssue[] {
  const out: SpellIssue[] = [];
  const add = (field: SpellIssue["field"], message: string, fixOnly = false) =>
    out.push({ field, message, ...(fixOnly ? { fixOnly: true } : {}) });
  if (!s.name) add("name", "Name is missing.", true);
  else if (knownNames.length) {
    const key = (n: string) => n.toLowerCase().replace(/[^a-z]/g, "");
    const k = key(s.name);
    if (!knownNames.some((n) => key(n) === k)) {
      const near = knownNames.filter(
        (n) => editDistance(key(n), k) <= Math.max(1, Math.floor(k.length / 6)),
      );
      if (near.length === 1)
        out.push({
          field: "name",
          message: `"${s.name}" isn't a known spell; is it "${near[0]}"?`,
          choices: [
            { label: near[0], apply: (x) => (x.name = near[0]) },
            { label: `${s.name} (as read)`, apply: () => {} },
          ],
        });
    }
  }
  if (s.level === null) add("level", "Level is missing.", true);
  if (!s.school) add("school", "School is missing.", true);
  if (!s.casting_time) add("casting_time", "Casting time is missing.", true);
  else if (!CAST.test(s.casting_time))
    add("casting_time", `Casting time "${s.casting_time}" isn't a usual form.`);
  if (!s.range) add("range", "Range is missing.", true);
  else if (!RANGE.test(s.range))
    add("range", `Range "${s.range}" isn't a usual form.`);
  if (!s.components.length) add("components", "Components are missing.", true);
  if (s.components.includes("M") && !s.material)
    add("material", "M is listed but the material is unreadable.");
  if (!s.duration) add("duration", "Duration is missing.", true);
  else if (!DURATION.test(s.duration))
    add("duration", `Duration "${s.duration}" isn't a usual form.`);
  if (!s.description) add("description", "Description is missing.", true);
  // Dice in the text must be dice ("4d4", not "4d" or "d4").
  // "d6s" is the plural of a die, not a misread.
  const bad = s.description.match(/\b\d+d(?!\d)|\b\d*d\d+(?!s\b)[A-Za-z]/);
  if (bad) add("description", `"${bad[0]}" isn't a readable die.`, true);
  for (const f of ["description", "higher_level"] as const)
    for (const t of fixDice(s[f]).unsure)
      add(f, `"${t}" should be a die (like 2d6) but is unreadable.`, true);
  // A cantrip's damage steps up by its own die: "1d6 ... (2d6), (3d6), (4d6)".
  const up = (s.description + " " + s.higher_level).match(
    /\((\d)d(\d+)\)[^(]*\((\d)d(\d+)\)[^(]*\((\d)d(\d+)\)/,
  );
  if (s.level === 0 && up) {
    const [, a, da, b, db, c, dc] = up.map(Number);
    if (!(da === db && db === dc && b === a + 1 && c === b + 1))
      add(
        "description",
        `The cantrip's damage steps (${a}d${da}, ${b}d${db}, ${c}d${dc}) don't count up by one die.`,
        true,
      );
  }
  if (
    s.level !== null &&
    s.level > 0 &&
    /Cantrip Upgrade/i.test(s.higher_level)
  )
    add("level", "A leveled spell has a cantrip upgrade: check the level.");
  if (s.level === 0 && /Higher-Level Spell Slot/i.test(s.higher_level))
    add("level", "A cantrip mentions spell slots: check the level.");
  return out;
}

/** Whether an entry is laid out like the 2024 books ("Level 3 Evocation (Wizard)"),
 * whose text the SRD 5.2.1 shares. */
export function is2024Layout(raw: string): boolean {
  return raw
    .split(/\r?\n/)
    .slice(0, 5)
    .some(
      (l) =>
        isLevelLine(l) &&
        (/^\s*Level/i.test(l) || /cantrip\s*\(/i.test(l.replace(/\s+/g, " "))),
    );
}
