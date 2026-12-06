// Parses OCR text of one 2024-format (5e) stat block into the 5e-bits monster shape
// the compendium stores. Pure: no I/O, so it is unit-tested on fixture text.
// OCR is noisy, so every field we could not read lands in `warnings` for the review screen.

export type Ability = { name: string; desc: string };

export type Monster = {
  name: string;
  size: string;
  type: string;
  alignment: string;
  armor_class: { value: number }[];
  initiative: { modifier: number; score: number } | null;
  hit_points: number | null;
  hit_dice: string;
  speed: Record<string, string | boolean>;
  strength: number | null;
  dexterity: number | null;
  constitution: number | null;
  intelligence: number | null;
  wisdom: number | null;
  charisma: number | null;
  saving_throws: Record<string, number>;
  skills: Record<string, number>;
  damage_vulnerabilities: string[];
  damage_resistances: string[];
  damage_immunities: string[];
  condition_immunities: string[];
  gear: string[];
  senses: Record<string, string | number>;
  languages: string;
  challenge_rating: number | null;
  xp: number | null;
  xp_in_lair: number | null;
  proficiency_bonus: number | null;
  special_abilities: Ability[];
  actions: Ability[];
  bonus_actions: Ability[];
  reactions: Ability[];
  legendary_actions_intro: string;
  legendary_actions: Ability[];
  book_page?: number;
  /** "2014": the older layout (Armor Class / Hit Points / Challenge, no Initiative). */
  format?: "2014";
  /** "CR None": a creature a spell or feature summons, which scales with its owner. */
  summoned?: true;
  import_check?: {
    ocr_confidence: number | null;
    confirmed: string[];
    fixed?: string[];
  };
};

/**
 * A field the parser could not read with certainty; the review screen must clear it.
 * `fixOnly`: ticking can't clear it, because saving would drop or blank the value.
 * `save`: the single value read; ticking the flag stores it as that save.
 */
export type Flag = {
  field: string;
  message: string;
  fixOnly?: boolean;
  save?: { ability: AbilityAbbr; value: number };
  /** Values the garbled characters could stand for, offered as one-tap choices. */
  candidates?: number[];
};

export type ParseResult = {
  monster: Monster;
  warnings: string[];
  flags: Flag[];
  /** Values the parser filled in because the math leaves only one answer. */
  fixes: { field: string; message: string }[];
};

const ABILITIES = [
  ["str", "strength"],
  ["dex", "dexterity"],
  ["con", "constitution"],
  ["int", "intelligence"],
  ["wis", "wisdom"],
  ["cha", "charisma"],
] as const;

export function editDistance(a: string, b: string): number {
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

/**
 * A section heading. Books print them in small caps with a coloured rule, which OCR
 * often mangles ("AcTiONS", "BONUSTACHIONS oo ©"), so match the first word(s) loosely.
 * Rules text never starts with these words followed by junk, and an entry ("Name.") is excluded.
 */
export function sectionOf(line: string): keyof Monster | undefined {
  // Spaced small caps from a PDF text layer: "A CTIO N S", "LEGENDARY A CTIONS".
  if (/^[A-Z\s]+$/.test(line.trim()) && /\b[A-Z]{1,2}\s[A-Z]/.test(line))
    line = line
      .replace(/\b([A-Z]{1,4}) (?=[A-Z])/g, (_, a) => a)
      .replace(/(?<=[A-Z]{2}) (?=[A-Z]{1,2}\b)/g, "");
  const words = line.replace(/^[^A-Za-z]+/, "").split(/\s+/);
  const w1 = (words[0] ?? "").replace(/[^A-Za-z]/g, "").toUpperCase();
  const w2 = (words[1] ?? "").replace(/[^A-Za-z]/g, "").toUpperCase();
  // "Actions." would start an entry named Actions, never a heading.
  if (/^[A-Za-z]+\./.test(words[0] ?? "")) return undefined;
  // A heading's first word is mostly capitals (small caps OCR as mixed case at worst).
  // A heading's first word is mostly capitals (small caps), or the line is just the
  // heading ("| Actions", "Bonus ACTIONS").
  const letters = (w: string | undefined) =>
    (w ?? "").replace(/[^A-Za-z]/g, "");
  const mostlyCaps = (w: string) =>
    w.length >= 5 && w.replace(/[^A-Z]/g, "").length >= w.length / 2;
  const short = words.filter((w) => /[A-Za-z]{2}/.test(w)).length <= 2;
  if (
    letters(words[0]).length < 5 ||
    !(mostlyCaps(letters(words[0])) || mostlyCaps(letters(words[1])) || short)
  )
    return undefined;
  // Closest heading wins ("ACTIONS" is 2 edits from "REACTIONS" too).
  const options: [string, string, keyof Monster][] = [
    [w1 + w2, "LEGENDARYACTIONS", "legendary_actions"],
    [w1 + w2, "BONUSACTIONS", "bonus_actions"],
    [w1, "BONUSACTIONS", "bonus_actions"],
    [w1, "LEGENDARY", "legendary_actions"],
    [w1, "BONUS", "bonus_actions"],
    [w1, "REACTIONS", "reactions"],
    [w1, "ACTIONS", "actions"],
    [w1, "TRAITS", "special_abilities"],
  ];
  let best: keyof Monster | undefined;
  let bestScore = Infinity;
  for (const [got, want, key] of options) {
    const dist = editDistance(got, want);
    if (dist > Math.max(1, Math.floor(want.length / 4))) continue;
    const score = dist / want.length;
    if (score < bestScore) {
      bestScore = score;
      best = key;
    }
  }
  if (best) return best;
  return undefined;
}

/** OCR of page art and borders: no lowercase letters and no digits, e.g. "REE RI [WE PERE". */
function isNoise(line: string): boolean {
  return (
    (line.length >= 6 && !/[a-z0-9]/.test(line)) ||
    // Art and rules OCR as short scraps: "w", "—", "CT — rm— Pr —". A wrapped short
    // word ("or", "to", "it.") is kept: scraps carry a symbol or are a lone letter.
    (!/\d/.test(line) &&
      !/[A-Za-z]{3}/.test(line) &&
      (/[^A-Za-z'.,;:()\s]/.test(line) || /^[B-HJ-Zb-z]$/.test(line)))
  );
}

const SIZES = ["Tiny", "Small", "Medium", "Large", "Huge", "Gargantuan"];

/**
 * Strip the box-border noise OCR leaves at line edges ("| ", " |", " l", " I").
 * A trailing "1" is kept unless `stripOne`: in rules text it is real ("for 1" / "hour").
 */
/**
 * "l" and "I" read for "1" where only a number can stand: dice ("ldl0" -> "1d10"), a
 * number with a digit in it ("l3" -> "13"), an average before dice ("ll (2d8 + 2)"), and
 * "l minute". Every value this touches is still checked by the math afterwards.
 */
export function fixDigitLetters(line: string): string {
  const one = (t: string) => t.replace(/[lI]/g, "1");
  return (
    line
      .replace(/\b([lI\d]+)d([lI\d]+)\b/g, (all, a: string, b: string) =>
        /\d/.test(a + b) ? `${one(a)}d${one(b)}` : all,
      )
      .replace(/\b(?=[lI]*\d)[lI\d]*[lI][lI\d]*\b/g, one)
      .replace(/\b([lI]{1,2})(?= \(\d+d\d)/g, one)
      .replace(/\bl(?= (?:minute|hour|mile|round|day|week|foot|inch)\b)/g, "1")
      // "reach S ft.": reach and range are multiples of 5, and S/§ is how OCR misreads 5.
      .replace(/\b(reach|range) [S§](?= ?ft\b|\/)/g, "$1 5")
      .replace(
        /\b(reach|range) (\d)[Oo](?= ?ft\b|\/)/g,
        (_, w, d) => `${w} ${d}0`,
      )
  );
}

export function cleanLine(line: string, stripOne = true): string {
  return line
    .replace(/[|¦]/g, " ")
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(stripOne ? /\s+[lIi1}\]]\s*$/ : /\s+[lIi}\]]\s*$/, "")
    .replace(/(\d)ft\b/g, "$1 ft")
    .replace(/\bnon magical\b/gi, "nonmagical")
    .replace(/\s+/g, " ")
    .trim();
}

/** OCR often reads "+" as "4" ("41" for "+1") or drops it. */
export function readSigned(raw: string | undefined): number | null {
  if (!raw) return null;
  let s = raw.replace(/[–—−]/g, "-").trim();
  if (/^4\d$/.test(s)) s = "+" + s[1];
  const n = Number.parseInt(s, 10);
  return Number.isFinite(n) ? n : null;
}

export type AbilityAbbr = (typeof ABILITIES)[number][0];

/** Letters OCR puts in place of digits, with every digit each might be. */
/** An AC printed tight against its label, read as one letter ("ACT", "ACY", "ACS"). */
const AC_GLYPH: Record<string, number[]> = {
  T: [7, 11, 17],
  Y: [9, 19],
  S: [5, 15],
  B: [8, 13, 18],
  Z: [12],
  G: [6, 16],
  O: [10],
};

const DIGIT_LIKE: Record<string, string[]> = {
  l: ["1"],
  I: ["1"],
  i: ["1"],
  "|": ["1"],
  "]": ["1"],
  "!": ["1"],
  T: ["1", "7"],
  // "S" is 5 most often, but 8 and 9 too ("CoN2S" was 29).
  S: ["5", "8", "9"],
  s: ["5", "8", "9"],
  O: ["0"],
  o: ["0"],
  Q: ["0"],
  D: ["0"],
  B: ["8"],
  Z: ["2"],
  z: ["2"],
  G: ["6"],
  g: ["9"],
};

/** Every whole number a garbled token could be (" 1S" -> 15 or 18). */
export function digitReadings(tok: string): number[] {
  let outs = [""];
  for (const ch of tok.replace(/[.,:;'"`]/g, "")) {
    const opts = /\d/.test(ch) ? [ch] : DIGIT_LIKE[ch];
    if (!opts) return [];
    outs = outs.flatMap((o) => opts.map((d) => o + d));
    if (outs.length > 16) return [];
  }
  return outs.filter((o) => o.length > 0).map(Number);
}

/** Every signed number a modifier token could be ("41" -> +1, "+43" -> +3 or +43, "#1" -> +1). */
export function signedReadings(raw: string | undefined): number[] {
  if (!raw) return [];
  const tok = raw.replace(/[–—−=]/g, "-").replace(/^#/, "+");
  const sign = tok[0] === "-" ? -1 : 1;
  const body = tok.replace(/^[+-]/, "");
  const vals = new Set<number>();
  for (const v of digitReadings(body)) vals.add(sign * v);
  // A "+" read as "4": "42" is +2, "+43" is +3.
  if (body.length >= 2 && body[0] === "4" && sign > 0)
    for (const v of digitReadings(body.slice(1))) vals.add(v);
  return [...vals];
}

function proficiencyFor(cr: number | null): number | null {
  if (cr === null) return null;
  return cr < 5 ? 2 : Math.min(9, Math.floor((cr - 1) / 4) + 2);
}

/**
 * Picks each ability score, and any save that differs from the modifier, from the raw
 * MOD/SAVE table tokens. A reading is kept only when it is the single value that fits
 * the game's math (score -> modifier; save = modifier + 0, PB or 2xPB). Anything else
 * becomes a flag for the DM to check.
 */
function resolveAbilities(
  m: Monster,
  raw: Partial<Record<AbilityAbbr, string[]>>,
  flags: Flag[],
  /** 2014 layout: saves come from the "Saving Throws" line, only for proficient ones. */
  legacySaves?: Partial<Record<AbilityAbbr, string>>,
) {
  const pb = m.proficiency_bonus ?? proficiencyFor(m.challenge_rating);
  for (const [abbr, key] of ABILITIES) {
    const label = abbr.toUpperCase();
    const toks = raw[abbr];
    if (!toks) {
      flags.push({
        field: key,
        message: `${label} wasn't found in the ability table.`,
        fixOnly: true,
      });
      continue;
    }
    const [scoreTok, modTok] = toks;
    const saveTok = legacySaves ? legacySaves[abbr] : toks[2];
    // A modifier printed without its sign ("7 2 -2") could be either sign; the score
    // decides which.
    const mods = [
      ...new Set([
        ...signedReadings(modTok),
        ...(modTok && /^\d$/.test(modTok) ? [-Number(modTok)] : []),
      ]),
    ].filter((v) => v >= -5 && v <= 10);
    // "l15": a border "l" glued before a two-digit score.
    const st = (scoreTok ?? "")
      .replace(/[.,:;'"`]/g, "")
      .replace(/^l(?=\d\d$)/, "");
    const fits = (v: number) =>
      v >= 1 && v <= 30 && (!mods.length || mods.includes(abilityMod(v)));
    const scoreReads = [
      ...digitReadings(st),
      // "15S" / "1l." : a stray character after the number.
      ...(st.length > 2 || /^\d\D$/.test(st)
        ? digitReadings(st.slice(0, -1))
        : []),
    ].filter(fits);
    const scores = [...new Set(scoreReads)];
    // Without a readable modifier nothing checks the score: accept only a score
    // OCR read as plain digits, and ask the DM to confirm it.
    const plain = /^\d{1,2}$/.test(st);
    if (scores.length !== 1 || (!mods.length && !plain)) {
      // Every score the modifier allows (a score is 1 to 30).
      const allowed = [
        ...new Set(mods.flatMap((v) => [10 + 2 * v, 11 + 2 * v])),
      ]
        .filter((v) => v >= 1 && v <= 30)
        .sort((a, b) => a - b);
      const hint =
        allowed.length && allowed.length <= 4
          ? ` The modifier allows ${allowed.slice(0, -1).join(", ")}${allowed.length > 1 ? " or " : ""}${allowed[allowed.length - 1]}.`
          : "";
      flags.push({
        field: key,
        message: `${label} score is unclear (read "${toks.join(" ")}").${hint}`,
        fixOnly: true,
      });
      // One readable modifier still checks the save; without it, say the save is
      // unchecked instead of dropping it.
      if (mods.length !== 1) {
        if (signedReadings(saveTok).some((v) => !mods.includes(v)))
          flags.push({
            field: "saving_throws",
            message: `${label} save can't be checked until the score is fixed.`,
            fixOnly: true,
          });
        continue;
      }
    } else {
      m[key] = scores[0];
      if (!mods.length)
        flags.push({
          field: key,
          message: `${label} modifier is unreadable (read "${toks.join(" ")}"), so the score ${scores[0]} is unchecked.`,
        });
    }
    const mod =
      m[key] !== null ? abilityMod(m[key] as number) : (mods[0] as number);
    // Saves are the modifier, or modifier + PB when proficient (no expertise on saves).
    // A save the 2014 "Saving Throws" line lists is always a proficient one.
    const allowed =
      pb === null ? null : legacySaves ? [mod + pb] : [mod, mod + pb];
    // A save printed without its sign ("-2 2") could be either sign.
    const saveReads = [
      ...new Set([
        ...signedReadings(saveTok),
        ...(saveTok && /^\d/.test(saveTok) && !/^0+$/.test(saveTok)
          ? signedReadings(saveTok).map((v) => -v)
          : []),
      ]),
    ];
    const saves = saveReads.filter((v) => !allowed || allowed.includes(v));
    if (saves.length === 1) {
      if (saves[0] !== mod) m.saving_throws[abbr] = saves[0];
    } else if (!saveTok && legacySaves) {
      // Not listed: the save is just the modifier.
    } else if (!saveTok) {
      // 2024 tables print every save, so a missing one is an OCR drop.
      flags.push({
        field: "saving_throws",
        message: `${label} save is missing.`,
        fixOnly: true,
      });
    } else {
      // One clear reading that breaks the math: the DM can confirm it as printed.
      // Several readings: only a fix in the text can say which one the book has.
      const reads = signedReadings(saveTok).filter((v) => v >= -5 && v <= 25);
      flags.push(
        reads.length === 1
          ? {
              field: "saving_throws",
              message: `${label} save is unclear (read "${saveTok}").`,
              save: { ability: abbr, value: reads[0] },
            }
          : {
              field: "saving_throws",
              message: `${label} save is unclear (read "${saveTok}"). Type the book's value.`,
              fixOnly: true,
            },
      );
    }
  }
}

export function abilityMod(score: number): number {
  return Math.floor((score - 10) / 2);
}

export function parseCr(raw: string): number | null {
  const s = raw.trim();
  const frac = s.match(/^(\d+)\s*\/\s*(\d+)$/);
  if (frac) return Number(frac[1]) / Number(frac[2]);
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

const num = (s: string) => Number(s.replace(/[,\s]/g, ""));
const titleCase = (s: string) => s.replace(/\b\w/g, (c) => c.toUpperCase());
/** Small caps set as a big first letter and smaller capitals read as two words:
 * "H ELLFIRE E NGINE" is "HELLFIRE ENGINE". */
const joinSmallCaps = (s: string) =>
  // Text layers sometimes store the small capitals as lowercase ("A mnizu").
  s.replace(/(^|\s)([A-Za-z]) (?=[A-Za-z]{2,})/g, "$1$2");

const CONDITIONS = new Set([
  "blinded",
  "charmed",
  "deafened",
  "exhaustion",
  "frightened",
  "grappled",
  "incapacitated",
  "invisible",
  "paralyzed",
  "petrified",
  "poisoned",
  "prone",
  "restrained",
  "stunned",
  "unconscious",
]);
const DAMAGE_TYPES = new Set([
  "acid",
  "bludgeoning",
  "cold",
  "fire",
  "force",
  "lightning",
  "necrotic",
  "piercing",
  "poison",
  "psychic",
  "radiant",
  "slashing",
  "thunder",
]);

/** "cold; bludgeoning, piercing, and slashing from nonmagical attacks" -> 2 items. */
function legacyDamageList(s: string): string[] {
  return s
    .split(";")
    .flatMap((part) =>
      /\b(from|that|except|while)\b/i.test(part) ? [part] : part.split(","),
    )
    .map((x) =>
      x
        .trim()
        .toLowerCase()
        .replace(/^and\s+/, "")
        .replace(/\.$/, ""),
    )
    .filter(Boolean);
}

function splitList(s: string): string[] {
  return s
    .split(/[,;]/)
    .map((x) => x.trim())
    .filter(Boolean);
}

const HEADER_KEYS = [
  "DamageResistances",
  "DamageVulnerabilities",
  "DamageImmunities",
  "ConditionImmunities",
  "AC",
  "HP",
  "Speed",
  "MOD",
  "STR",
  "INT",
  "Skills",
  "Saving Throws",
  "Resistances",
  "Vulnerabilities",
  "Immunities",
  "Gear",
  "Senses",
  "Languages",
  "CR",
];

/**
 * Fixes an OCR-damaged field label ("lmmunities Acid" -> "Immunities Acid"), so the
 * field isn't swallowed by the line before it as a wrapped value.
 */
function fixHeaderLabel(line: string): string {
  const m = line.match(/^([A-Za-z|!1]{5,})(?![A-Za-z])/);
  if (!m) return line;
  const word = m[1].toLowerCase();
  for (const k of HEADER_KEYS) {
    if (k.length < 5 || k.includes(" ")) continue;
    if (word === k.toLowerCase()) return line;
    // Same length only: OCR swaps letters ("lmmunities"), while a wrapped value
    // can start with a real word one letter off ("language but can't speak").
    if (
      word.length === k.length &&
      editDistance(word, k.toLowerCase()) <= (k.length >= 9 ? 2 : 1)
    )
      return k + line.slice(m[1].length);
  }
  return line;
}

/** True when the line starts a new header field (so a wrapped value ends). */
function startsHeaderField(line: string, prev = ""): boolean {
  // "languages but can't speak" under a Languages line is its wrapped value: a
  // lowercase label repeating the field above it. Any other label counts, in any case.
  if (/^[a-z]/.test(line)) {
    const w = line.split(/\s+/)[0].toLowerCase();
    if (prev.toLowerCase().startsWith(w)) return false;
  }
  return (
    isCrLine(line) ||
    isAbilityRow(line) ||
    // The "MOD SAVE" heading is never part of the field above it.
    isColumnHeading(line) ||
    /^AC\S{1,3}\s+Initiative/i.test(line) ||
    HEADER_KEYS.some((k) => new RegExp(`^${k}(?![A-Za-z])`, "i").test(line))
  );
}

/** The ability table's "MOD SAVE MOD SAVE MOD SAVE" line, however garbled ("10D SAV"). */
function isColumnHeading(line: string): boolean {
  const toks = line.split(/\s+/).filter(Boolean);
  const like = (t: string) =>
    editDistance(t.toUpperCase(), "MOD") <= 2 ||
    editDistance(t.toUpperCase(), "SAVE") <= 2;
  // Art scraps may trail it ("MOD SAVE MOD SAVE icon Eke"), but never a number.
  return (
    toks.length >= 2 && like(toks[0]) && (!/\d/.test(line) || toks.every(like))
  );
}

/** "CR 5 (XP 1,800; PB +3)", also with the number garbled ("CRS (XP 1,800"). */
function isCrLine(line: string): boolean {
  return /^CR\s*[^\s(]{0,5}\s*\(\s*XP/i.test(line);
}

/** An ability table row, even when OCR mangled its first label ("S'R 9 -1 -1 Dex1 +0 +2 Con9"). */
function isAbilityRow(line: string): boolean {
  if (/^(STR|INT)(?![A-Za-z]{2})/i.test(line)) return true;
  const marks = line.match(/(?:^|\s)(DEX|CON|WIS|CHA)[A-Za-z]?\s*[\dOlIST]/gi);
  return (marks?.length ?? 0) >= 2;
}

export const XP_BY_CR: Record<string, number> = {
  "0": 10,
  "0.125": 25,
  "0.25": 50,
  "0.5": 100,
  "1": 200,
  "2": 450,
  "3": 700,
  "4": 1100,
  "5": 1800,
  "6": 2300,
  "7": 2900,
  "8": 3900,
  "9": 5000,
  "10": 5900,
  "11": 7200,
  "12": 8400,
  "13": 10000,
  "14": 11500,
  "15": 13000,
  "16": 15000,
  "17": 18000,
  "18": 20000,
  "19": 22000,
  "20": 25000,
  "21": 33000,
  "22": 41000,
  "23": 50000,
  "24": 62000,
  "25": 75000,
  "26": 90000,
  "27": 105000,
  "28": 120000,
  "29": 135000,
  "30": 155000,
};

/** XP a CR is worth; CR 0 prints 0 or 10. */
export function xpFits(cr: number, xp: number): boolean {
  return XP_BY_CR[String(cr)] === xp || (cr === 0 && xp === 0);
}

/**
 * Reads a CR token, garbled or not ("1/4", "CRO" -> 0, "CRS" -> 5). A garbled one is
 * kept only when the XP on the same line confirms exactly one reading.
 */
function readCr(tok: string, xp: number | null): number | null | "unclear" {
  const t = tok.replace(/\s+/g, "");
  if (/^\d+(\/\d+)?$/.test(t)) return parseCr(t);
  const parts = t.split("/");
  if (parts.length > 2) return "unclear";
  const reads =
    parts.length === 2
      ? digitReadings(parts[0]).flatMap((a) =>
          digitReadings(parts[1]).map((b) => a / b),
        )
      : digitReadings(t);
  const valid = [...new Set(reads)].filter(
    (c) => XP_BY_CR[String(c)] !== undefined,
  );
  if (xp === null) return "unclear";
  const ok = valid.filter((c) => xpFits(c, xp));
  return ok.length === 1 ? ok[0] : "unclear";
}

/** 2014-layout field labels, renamed to the 2024 ones the header loop reads. */
function legacyLabel(line: string): string {
  let r: RegExpMatchArray | null;
  if ((r = line.match(/^Arm[o0]u?r\s*C[l1I]ass?\b\s*(.*)$/i)))
    return `AC ${r[1]}`;
  if ((r = line.match(/^Hit\s*Po[il1]nts?\b\s*(.*)$/i))) return `HP ${r[1]}`;
  if (
    (r = line.match(
      /^Damage\s+(Resistances|Vulnerabilities|Immunities)\b\s*(.*)$/i,
    ))
  )
    return `Damage${titleCase(r[1].toLowerCase())} ${r[2]}`;
  if ((r = line.match(/^Condition\s+Immunities\b\s*(.*)$/i)))
    return `ConditionImmunities ${r[1]}`;
  if ((r = line.match(/^Challenge\b\s*(.*)$/i))) {
    // "Challenge 10 (5,900 XP)", "Challenge 4 (1,100 XP) Proficiency Bonus +2"
    const c = r[1].match(
      /^(\S{1,5})\s*\(\s*([\d,.\s]+?)\s*XP\b([^)]*)\)\s*(?:Proficiency\s+Bonus\s*([+\-–]?\s*\S{1,2}))?/i,
    );
    if (!c) return `CR ${r[1]}`;
    const lair = c[3].match(/([\d,]+)\s*XP\s*in lair/i);
    return `CR ${c[1]} (XP ${c[2].replace(/\s/g, "")}${lair ? ` or ${lair[1]} in lair` : ""}${c[4] ? `; PB ${c[4].replace(/\s/g, "")}` : ""})`;
  }
  return line;
}

const ABILITY_LABELS = /^(?:\W*(STR|DEX|CON|INT|WIS|CHA)\W*(?:\s+|$)){3,6}$/i;
/**
 * "21 (+5) 9 (-1) 15 (+2) ..." under a "STR DEX CON ..." row: score and modifier tokens.
 * OCR drops brackets and reads "(+" as "4" ("1542)" is "15 (+2)"), so each pair is cut
 * at its ")" and split into a score and a modifier the math then checks.
 */
function legacyAbilityPairs(line: string): [string, string][] {
  if (!/\)/.test(line)) return [];
  const chunks = line.replace(/[}\]]/g, ")").split(")").slice(0, -1);
  const out: [string, string][] = [];
  for (const raw of chunks) {
    const c = raw.trim().replace(/[–—−]/g, "-");
    if (!c) continue;
    const sep =
      c.match(/^(\S{1,3}?)\s*[({]\s*(.*)$/) ?? c.match(/^(\S{1,3})\s+(.*)$/);
    if (sep) {
      out.push([sep[1], sep[2].replace(/\s+/g, "")]);
      continue;
    }
    // No bracket or space: "1542" -> "15" and "42" (a "+" read as "4").
    const t = c.replace(/\s+/g, "");
    if (t.length >= 3) out.push([t.slice(0, 2), t.slice(2)]);
    else out.push([t, ""]);
  }
  return out;
}

const SPELL_LIST_END = /(At Will|\d\/Day(?: Each)?|\(\d+ slots?\)):[^:.]*$/i;

// "Name. Text", or "Name." alone when OCR puts the text on the next line.
const ENTRY_START =
  /^([A-Z][A-Za-z'’\- ]{0,60}?(?: \([^)]{1,60}\))?)\.(?:\s+(.*))?$/;

export function parseStatBlock(text: string): ParseResult {
  const warnings: string[] = [];
  const flags: Flag[] = [];
  const fixes: ParseResult["fixes"] = [];
  const lines = text
    .split(/\r?\n/)
    .map((l) => cleanLine(l, false))
    // Ability rows keep their letters: there the math decides ("l3" may be a border
    // and a 3), so a guess here would bypass it.
    .map((l) =>
      isAbilityRow(l) || (l.match(/\(\s*[+\-–—−]/g)?.length ?? 0) >= 3
        ? l
        : fixDigitLetters(l),
    )
    .filter((l) => l.length > 0);

  // 2014 layout: "Armor Class", "Hit Points", "Challenge" instead of AC / HP / CR.
  // Only header lines count: rules text can wrap onto a line starting "Hit Points".
  const legacy = lines
    .slice(0, 12)
    .some((l) =>
      /^(Arm[o0]u?r\s*C[l1I]ass\b|Hit\s*Po[il1]nts?\s+\S*\d|Challenge\s+[\dOlI/]+\s*\()/i.test(
        l,
      ),
    );
  if (legacy)
    // "Proficiency Bonus +2" sits beside or under Challenge; keep it on the CR line.
    for (let k = lines.length - 1; k > 0; k--)
      if (
        /^Proficiency\s+Bonus/i.test(lines[k]) &&
        /^Challenge\b/i.test(lines[k - 1])
      ) {
        lines[k - 1] += " " + lines[k];
        lines.splice(k, 1);
      }

  const m: Monster = {
    name: "",
    size: "",
    type: "",
    alignment: "",
    armor_class: [],
    initiative: null,
    hit_points: null,
    hit_dice: "",
    speed: {},
    strength: null,
    dexterity: null,
    constitution: null,
    intelligence: null,
    wisdom: null,
    charisma: null,
    saving_throws: {},
    skills: {},
    damage_vulnerabilities: [],
    damage_resistances: [],
    damage_immunities: [],
    condition_immunities: [],
    gear: [],
    senses: {},
    languages: "",
    challenge_rating: null,
    xp: null,
    xp_in_lair: null,
    proficiency_bonus: null,
    special_abilities: [],
    actions: [],
    bonus_actions: [],
    reactions: [],
    legendary_actions_intro: "",
    legendary_actions: [],
  };
  if (legacy) m.format = "2014";

  // Name and the "Size Type (tag), Alignment" line.
  // Border or art debris can lead the type line ("! Medium celestial").
  const typeIdx = lines.findIndex((l) =>
    new RegExp(`^(${SIZES.join("|")})\\b`, "i").test(
      l.replace(/^[^A-Za-z]{1,4}/, ""),
    ),
  );
  if (typeIdx > 0) {
    lines[typeIdx] = lines[typeIdx].replace(/^[^A-Za-z]{1,4}/, "");
    // Debris after the name ("ABOLETH A", "CENTAUR ER 4"): short tokens with no letters
    // in common with a name word. Names in brackets ("(Type 1)") are kept.
    const nameWords = lines[typeIdx - 1]
      .replace(/^[^A-Za-z(]+/, "")
      .split(/\s+/);
    while (
      nameWords.length > 1 &&
      !/\)$/.test(nameWords[nameWords.length - 1]) &&
      /^[^()]{1,2}$/.test(nameWords[nameWords.length - 1]) &&
      nameWords.some((w) => /[A-Za-z]{3}/.test(w))
    )
      nameWords.pop();
    m.name = titleCase(joinSmallCaps(nameWords.join(" ")).toLowerCase());
    const tl = lines[typeIdx];
    const comma = tl.lastIndexOf(",");
    const left = comma >= 0 ? tl.slice(0, comma) : tl;
    m.alignment =
      comma >= 0
        ? tl
            .slice(comma + 1)
            .trim()
            .toLowerCase()
        : "";
    const sizeMatch = left.match(
      new RegExp(
        `^((?:${SIZES.join("|")})(?: or (?:${SIZES.join("|")}))?)\\s+(.*)$`,
        "i",
      ),
    );
    if (sizeMatch) {
      m.size = titleCase(sizeMatch[1].toLowerCase()).replace(" Or ", " or ");
      m.type = sizeMatch[2].toLowerCase();
    }
  } else {
    m.name = lines[0] ? titleCase(joinSmallCaps(lines[0]).toLowerCase()) : "";
    warnings.push("Could not find the size/type/alignment line.");
  }
  if (!m.name) warnings.push("Missing name.");
  if (!m.alignment) warnings.push("Missing alignment.");

  // Header fields until the first section heading.
  let i = Math.max(typeIdx + 1, 1);
  const header: string[] = [];
  for (; i < lines.length; i++) {
    if (sectionOf(lines[i]) !== undefined) break;
    // The CR line is the last header field; a garbled heading may follow it.
    const last = header[header.length - 1] ?? "";
    if (/^CR/i.test(last) && last.includes(")")) break;
    // Border noise at a header line's end ("Acid 1") is never a value.
    let l = fixHeaderLabel(cleanLine(lines[i]));
    // Art debris between header lines: only 1-2 letter scraps ("RE i Ge en").
    if (
      /^(?:[A-Za-z]{1,2}\s+){2,}[A-Za-z]{1,2}$/.test(l) &&
      !/^(AC|HP|CR)\b/.test(l)
    )
      continue;
    if (legacy) {
      l = legacyLabel(l);
      // The "STR DEX CON INT WIS CHA" labels sit on their own row; the next row has
      // "score (mod)" pairs. Rewrite them as one 2024-style row the ability code reads.
      if (ABILITY_LABELS.test(l)) continue;
      const pairs = legacyAbilityPairs(l);
      if (pairs.length >= 3 && !/^(AC|HP)\b/.test(l)) {
        const names = ["STR", "DEX", "CON", "INT", "WIS", "CHA"];
        l = pairs
          .slice(0, 6)
          .map(([sc, md], k) => `${names[k]} ${sc} ${md}`)
          .join(" ");
        if (pairs.length < 6)
          flags.push({
            field: "abilities",
            message: `Only ${pairs.length} of the 6 ability scores were read ("${lines[i].slice(0, 40)}").`,
            fixOnly: true,
          });
      }
    }
    if (header.length > 0 && !startsHeaderField(l, last)) {
      header[header.length - 1] += " " + l; // wrapped value
    } else {
      header.push(l);
    }
  }

  const rawAbilities: Partial<Record<AbilityAbbr, string[]>> = {};
  const legacySaves: Partial<Record<AbilityAbbr, string>> = {};
  for (const h of header) {
    let r: RegExpMatchArray | null;
    // Each number must be read whole: "AC 1T" must not become AC 1.
    // "ACT Initiative +1": the AC number itself is garbled, the rest is fine.
    if (/^AC(?![A-Za-z])/i.test(h) || /^AC\S{1,3}\s+Initiative/i.test(h)) {
      const ac = h.match(/^AC\s*(\d+)(?=[\s(]|$)/i);
      if (ac) m.armor_class = [{ value: Number(ac[1]) }];
      else {
        // "AC 1T": two characters, each with a few readings, give the choices.
        const tok = h.match(/^AC\s*(\S{1,2})(?=[\s(]|$)/i)?.[1] ?? "";
        // One glyph can be two digits run together ("ACT" was AC 11).
        const cands = [
          ...new Set([...digitReadings(tok), ...(AC_GLYPH[tok] ?? [])]),
        ]
          .filter((v) => v >= 5 && v <= 30)
          .sort((a, b) => a - b);
        flags.push({
          field: "armor_class",
          message: `AC is unreadable ("${h.slice(0, 30)}").`,
          fixOnly: true,
          ...(cands.length ? { candidates: cands } : {}),
        });
      }
      if (/Initiative/i.test(h)) {
        const ini = h.match(/Initiative\s*([+\-–]?\d+)\s*\((\d+)\)/i);
        const iniMod = h.match(/Initiative\s*([+\-–]\d+)\b/i);
        if (ini)
          m.initiative = {
            modifier: readSigned(ini[1]) ?? 0,
            score: Number(ini[2]),
          };
        else if (iniMod) {
          // The score is always 10 + the modifier, so a garbled score is no loss.
          const mod = readSigned(iniMod[1]) ?? 0;
          m.initiative = { modifier: mod, score: 10 + mod };
          fixes.push({
            field: "initiative",
            message: `Initiative score filled in as ${10 + mod}: it was unreadable, and it is always 10 + the modifier.`,
          });
        } else
          flags.push({
            field: "initiative",
            message: `Initiative is unreadable ("${h.slice(h.search(/Initiative/i), 40)}").`,
            fixOnly: true,
          });
      }
    } else if (/^HP(?![A-Za-z])/i.test(h)) {
      const hp = h.match(/^HP\s*(\d+)(?=[\s(]|$)\s*(?:\(([^)]*)\))?/i);
      if (hp) {
        m.hit_points = Number(hp[1]);
        m.hit_dice = (hp[2] ?? "").replace(/\s+/g, "");
      } else
        flags.push({
          field: "hit_points",
          message: `HP is unreadable ("${h.slice(0, 30)}").`,
          fixOnly: true,
        });
    } else if ((r = h.match(/^Speed\s+(.*)$/i))) {
      // "30 ft, Fly 60 ft." - OCR often turns the period into a comma or drops it.
      const re = /(?:\b([A-Za-z]+)\s+)?(\d+)\s*ft\b[.,;]?\s*(\(hover\))?/gi;
      for (const sp of r[1].matchAll(re)) {
        const mode = (
          sp[1] && !/^speed$/i.test(sp[1]) ? sp[1] : "walk"
        ).toLowerCase();
        m.speed[mode] = `${sp[2]} ft.`;
        if (sp[3]) m.speed.hover = true;
      }
      // Whatever no speed matched ("Fly 6O ft.") would be dropped silently.
      const left = r[1]
        .replace(re, " ")
        .replace(/[\s.,;]+/g, " ")
        .trim();
      if (!Object.keys(m.speed).length || /[A-Za-z0-9]/.test(left))
        flags.push({
          field: "speed",
          message: Object.keys(m.speed).length
            ? `Part of the speed is unreadable ("${left.slice(0, 40)}").`
            : `Speed is unreadable ("${r[1].slice(0, 40)}").`,
          fixOnly: true,
        });
    } else if (isAbilityRow(h)) {
      // Keep the raw tokens; they are resolved once CR (and so PB) is known.
      const marks = [...h.matchAll(/(STR|DEX|CON|INT|WIS|CHA)/gi)];
      // A row whose first label OCR mangled ("S'R 9 -1 -1 Dex1"): the numbers
      // before DEX (or WIS) belong to STR (or INT).
      const first = marks[0]?.[1].toLowerCase();
      if ((first === "dex" || first === "wis") && (marks[0].index ?? 0) > 0) {
        const lead = h
          .slice(0, marks[0].index)
          .replace(/^[^\d\s]{1,4}\s*/, "")
          .trim();
        const abbr: AbilityAbbr = first === "dex" ? "str" : "int";
        if (/\d/.test(lead) && !rawAbilities[abbr])
          rawAbilities[abbr] = lead.split(/\s+/).slice(0, 3);
      }
      marks.forEach((mk, n) => {
        const abbr = mk[1].toLowerCase() as AbilityAbbr;
        if (rawAbilities[abbr]) return;
        const end = n + 1 < marks.length ? marks[n + 1].index : h.length;
        const seg = h
          .slice((mk.index ?? 0) + 3, end)
          // OCR junk glued to the label ("ConN16"); "l" is a 1 ("Conl5").
          .replace(/^[A-HJ-NP-RU-Za-fh-kmnp-rt-z]+/, "")
          .trim();
        const parts = seg.split(/\s+/);
        rawAbilities[abbr] = parts.slice(0, 3);
        // Words after the three numbers are a field OCR merged into the row.
        if (/[A-Za-z]{3}/.test(parts.slice(3).join(" ")))
          flags.push({
            field: "block",
            message: `Ability row has unread text ("${parts.slice(3).join(" ").slice(0, 30)}").`,
            fixOnly: true,
          });
      });
    } else if ((r = h.match(/^Skills\s+(.*)$/i))) {
      for (const part of splitList(r[1])) {
        const sk = part
          .replace(/([+\-–])\s+(?=\d)/, "$1")
          .match(/^([A-Za-z][A-Za-z ]*?)\s*([+\-–#]?\d{1,2})\b/);
        const vals = sk ? signedReadings(sk[2]) : [];
        // Text after the bonus ("Stealth +4 lmmunities Acid") is a field OCR hid here.
        if (sk && /[A-Za-z]{2}/.test(part.slice(sk[0].length)))
          flags.push({
            field: "skills",
            message: `Skills line has unread text ("${part.slice(sk[0].length).trim().slice(0, 30)}").`,
            fixOnly: true,
          });
        if (sk && vals.length) {
          // "+13" and "413" both appear; the math check catches the rare wrong pick.
          m.skills[sk[1].trim().toLowerCase()] =
            vals.length === 1 ? vals[0] : (readSigned(sk[2]) ?? vals[0]);
        } else if (/[A-Za-z]{3}/.test(part)) {
          flags.push({
            field: "skills",
            message: `Skill "${part.slice(0, 30)}" is unreadable.`,
            fixOnly: true,
          });
        }
      }
    } else if (
      (r = h.match(/^Damage(Resistances|Vulnerabilities|Immunities)\s+(.*)$/))
    ) {
      // 2014: "cold; bludgeoning, piercing, and slashing from nonmagical attacks"
      const key = (
        {
          Resistances: "damage_resistances",
          Vulnerabilities: "damage_vulnerabilities",
          Immunities: "damage_immunities",
        } as const
      )[r[1] as "Resistances"];
      m[key] = legacyDamageList(r[2]);
      for (const it of m[key]) {
        const first = it.replace(/^and\s+/, "").split(/[\s(,]/)[0];
        if (!DAMAGE_TYPES.has(first))
          flags.push({
            field: key,
            message: `Damage ${r[1]} item "${it.slice(0, 30)}" isn't a damage type.`,
          });
      }
    } else if ((r = h.match(/^ConditionImmunities\s+(.*)$/))) {
      m.condition_immunities = splitList(r[1]).map((x) =>
        x.toLowerCase().replace(/^and\s+/, ""),
      );
      for (const it of m.condition_immunities)
        if (!CONDITIONS.has(it.split(/[\s(]/)[0]))
          flags.push({
            field: "condition_immunities",
            message: `Condition immunity "${it.slice(0, 30)}" isn't a condition.`,
          });
    } else if ((r = h.match(/^Saving Throws\s+(.*)$/i))) {
      for (const raw of splitList(r[1])) {
        // A text layer splits words ("Wi s +9", "Con + 14").
        const part = raw
          .replace(/^([A-Za-z])\s?([A-Za-z])\s?([A-Za-z])\b/, "$1$2$3")
          .replace(/([+\-–])\s+(?=\d)/, "$1");
        const sv = part.match(
          /^(Str|Dex|Con|Int|Wis|Cha)\w*\s*([+\-–#]?\S{1,3})$/i,
        );
        if (sv) legacySaves[sv[1].toLowerCase() as AbilityAbbr] = sv[2];
        else
          flags.push({
            field: "saving_throws",
            message: `Save "${part.slice(0, 30)}" is unreadable.`,
            fixOnly: true,
          });
      }
    } else if ((r = h.match(/^(Resistances|Vulnerabilities)\s+(.*)$/i))) {
      const list = splitList(r[2]).map((s) => s.toLowerCase());
      const key = /^r/i.test(r[1])
        ? "damage_resistances"
        : "damage_vulnerabilities";
      m[key] = list;
      for (const it of list)
        if (!DAMAGE_TYPES.has(it.replace(/^and\s+/, "").split(/[\s(]/)[0]))
          flags.push({
            field: key,
            message: `${r[1]} item "${it.slice(0, 30)}" isn't a damage type.`,
          });
    } else if ((r = h.match(/^Immunities\s+(.*)$/i))) {
      // 2024 format: "Poison; Charmed, Poisoned" (damage; conditions), but a block with
      // only one kind has no semicolon, so sort each item by name.
      m.damage_immunities = [];
      m.condition_immunities = [];
      for (const item of splitList(r[1].replace(/;/g, ","))) {
        const it = item.toLowerCase();
        const word = it.replace(/^and\s+/, "").split(/[\s(]/)[0];
        if (CONDITIONS.has(word)) m.condition_immunities.push(it);
        else {
          m.damage_immunities.push(it);
          if (!DAMAGE_TYPES.has(word))
            flags.push({
              field: "damage_immunities",
              message: `Immunity "${item.slice(0, 30)}" is neither a damage type nor a condition.`,
            });
        }
      }
    } else if ((r = h.match(/^Gear\s+(.*)$/i))) {
      m.gear = splitList(r[1]);
    } else if ((r = h.match(/^Senses\s+(.*)$/i))) {
      for (const part of splitList(r[1])) {
        const pp = part.match(/^Passive Perception\s*(\d+)\b/i);
        if (pp) {
          m.senses.passive_perception = Number(pp[1]);
          // Text after it is a field OCR merged here ("Passive Perception 14 Lnguages ...").
          if (/[A-Za-z0-9]/.test(part.slice(pp[0].length)))
            flags.push({
              field: "senses",
              message: `Senses line has unread text ("${part.slice(pp[0].length).trim().slice(0, 30)}").`,
              fixOnly: true,
            });
          continue;
        }
        const s = part.match(/^(\w+)\s+(\d+)\s*ft\b/i);
        if (s) m.senses[s[1].toLowerCase()] = `${s[2]} ft.`;
        else if (/[A-Za-z]{4}/.test(part))
          flags.push({
            field: "senses",
            message: `Sense "${part.slice(0, 30)}" is unreadable.`,
            fixOnly: true,
          });
      }
    } else if ((r = h.match(/^Languages(?:\s+|\s*(?=[-–—]))(.*)$/i))) {
      // A lone dash is the book's "none".
      m.languages = /^[-–—]+$/.test(r[1].trim()) ? "—" : r[1].trim();
    } else if (/^CR/i.test(h) && (r = h.match(/^CR\s*([^(]*?)\s*\((.*)$/i))) {
      const xp = r[2].match(/XP\s*([\d,]+)\b/i);
      if (xp) m.xp = num(xp[1]);
      const lair = r[2].match(/or\s*([\d,]+)\s*in lair/i);
      if (lair) m.xp_in_lair = num(lair[1]);
      const pb = r[2].match(/PB\s*([+\-–]?\d+)\b/i);
      if (pb) m.proficiency_bonus = readSigned(pb[1]);
      const cr = readCr(r[1], m.xp);
      if (/^none$/i.test(r[1].trim())) {
        // Summons print "CR None (XP 0; PB equals your Proficiency Bonus)".
        m.summoned = true;
        m.xp = 0;
      } else if (typeof cr === "number") m.challenge_rating = cr;
      else
        flags.push({
          field: "challenge_rating",
          message: `CR is unreadable ("${h.slice(0, 20)}").`,
          fixOnly: true,
        });
    } else if (!isColumnHeading(h)) {
      // A line no field claimed could hide one ("Vulnerabilities" garbled).
      flags.push({
        field: "block",
        message: `Couldn't read this line: "${h.slice(0, 40)}".`,
        fixOnly: true,
      });
    }
  }

  resolveAbilities(m, rawAbilities, flags, legacy ? legacySaves : undefined);
  // 2014 saves are printed in full on their own line, so keep each readable one even
  // when its score wasn't read; the math checks it once the score is known.
  if (legacy)
    for (const [abbr, tok] of Object.entries(legacySaves) as [
      AbilityAbbr,
      string,
    ][]) {
      const key = ABILITIES.find(([a]) => a === abbr)![1];
      if (m[key] !== null || abbr in m.saving_throws) continue;
      const reads = signedReadings(tok).filter((v) => v >= -5 && v <= 25);
      if (reads.length === 1 && /^[+\-–]\d/.test(tok))
        m.saving_throws[abbr] = reads[0];
    }

  if (!m.armor_class.length) warnings.push("Missing AC.");
  if (m.hit_points === null) warnings.push("Missing HP.");
  if (m.challenge_rating === null) warnings.push("Missing CR.");
  for (const [, key] of ABILITIES) {
    if (m[key] === null) warnings.push(`Missing ${key}.`);
  }

  // Sections: "Name. text" entries; wrapped lines continue the previous entry.
  let section: keyof Monster | null = null;
  let current: Ability | null = null;
  for (; i < lines.length; i++) {
    const l = lines[i];
    const sec = sectionOf(l);
    if (sec !== undefined) {
      section = sec;
      current = null;
      continue;
    }
    // The intro line itself proves the Legendary Actions heading was there.
    if (/^Legendary Action Uses/i.test(l) && section !== "legendary_actions") {
      section = "legendary_actions";
      current = null;
    }
    if (isNoise(l)) continue;
    // "javelin. Melee or Ranged..." after a finished entry: OCR lowercased the name.
    const lc = l.match(/^([a-z]{4,})\.\s+[A-Z]/);
    const e: RegExpMatchArray | null = (
      lc && current && endsSentence(current.desc)
        ? l[0].toUpperCase() + l.slice(1)
        : l
    ).match(ENTRY_START);
    if (!section && legacy && e && isEntryName(e[1])) {
      // 2014 blocks print traits with no heading.
      section = /^Multiattack$/i.test(e[1].trim())
        ? "actions"
        : "special_abilities";
    }
    if (!section) {
      // The heading after the CR line was unreadable ("TRAD:", "ARAVIS Eo Sel").
      // Traits come first; say where the entries were filed.
      if (!e || !isEntryName(e[1])) continue;
      section = /^Multiattack$/i.test(e[1].trim())
        ? "actions"
        : "special_abilities";
      flags.push({
        field: section,
        message: `The heading above "${e[1].trim()}" is unreadable; it was filed under ${section === "actions" ? "Actions" : "Traits"}. Check.`,
      });
    }
    if (
      e &&
      isEntryName(e[1]) &&
      // OCR often turns an entry's final period into a comma.
      (!current ||
        endsSentence(current.desc) ||
        /,$/.test(current.desc) ||
        // A spell list ends without a period ("1/day each: fly, wish").
        SPELL_LIST_END.test(current.desc))
    ) {
      current = { name: e[1].trim(), desc: (e[2] ?? "").trim() };
      (m[section] as Ability[]).push(current);
    } else if (current) {
      current.desc = joinWrapped(current.desc, l);
    } else if (section === "legendary_actions") {
      m.legendary_actions_intro = joinWrapped(m.legendary_actions_intro, l);
    } else {
      warnings.push(`Text without an entry name: "${l.slice(0, 40)}"`);
    }
  }
  if (!m.actions.length) warnings.push("No actions found.");

  // A selection that cuts the block off, or holds two blocks, can't be fixed line by line.
  const last = current?.desc ?? "";
  if (!m.actions.length)
    flags.push({
      field: "block",
      message:
        "No Actions found: the selection may cut off part of the block. Select the whole stat block, including any part in the next column.",
      fixOnly: true,
    });
  else if (
    current &&
    !endsSentence(last) &&
    // A spell list ends without a period.
    !SPELL_LIST_END.test(last)
  )
    flags.push({
      field: "block",
      message: `The text stops mid-sentence ("…${last.slice(-30)}"). The selection may cut off the end of the block.`,
      fixOnly: true,
    });
  const crLines = lines.filter(isCrLine).length;
  const strRows = lines.filter((l) => /^(STR|INT)\s*\d/i.test(l)).length;
  if (crLines > 1 || strRows > 2)
    flags.push({
      field: "block",
      message:
        "The selection seems to hold more than one stat block. Select one block only.",
      fixOnly: true,
    });

  // Alignment is a short phrase from a fixed vocabulary; anything else is OCR junk ("Neutral bg").
  const ALIGN =
    /^(lawful|neutral|chaotic|good|evil|unaligned|any|alignment|typically|or|and|non-good|non-evil|non-lawful|non-chaotic)$/;
  const odd = m.alignment.split(/[\s,]+/).filter((w) => w && !ALIGN.test(w));
  if (odd.length)
    flags.push({
      field: "alignment",
      message: `Alignment "${m.alignment}" has unexpected words (${odd.join(", ")}).`,
    });

  return { monster: m, warnings, flags, fixes };
}

const MINOR = new Set([
  "a",
  "an",
  "and",
  "as",
  "at",
  "by",
  "for",
  "from",
  "in",
  "of",
  "on",
  "or",
  "the",
  "to",
  "with",
]);

/** Entry names are Title Case ("Eldritch Burst", "Sleep Breath"); prose is not ("Slashing damage"). */
function isEntryName(name: string): boolean {
  const ws = name
    .replace(/\s*\([^)]*\)\s*/g, " ")
    .trim()
    .split(/\s+/);
  if (!ws[0] || ws[0].replace(/[^A-Za-z]/g, "").length < 2) return false;
  return ws.every((w, i) => (i > 0 && MINOR.has(w)) || /^[A-Z0-9]/.test(w));
}

/** A wrapped line continues mid-sentence; a new entry follows a finished one. */
function endsSentence(text: string): boolean {
  return /[.!?:)"'\]]\s*$/.test(text);
}

/** Join a wrapped line, undoing end-of-line hyphenation ("crea-" + "ture"). */
function joinWrapped(prev: string, next: string): string {
  if (!prev) return next;
  if (/[a-z]-$/.test(prev) && /^[a-z]/.test(next))
    return prev.slice(0, -1) + next;
  return prev + " " + next;
}
