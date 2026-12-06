// A spell selection to review: up to three reads (OCR, the PDF's text layer, a sharper
// OCR pass) merged field by field. A field takes the value that passes its checks; where
// two clean reads disagree, a third read decides, and otherwise the DM picks.

import { sameEntry } from "./srd-names";
import {
  checkSpell,
  fixDice,
  parseSpell,
  type Spell,
  type SpellIssue,
} from "./parse-spell";

export type SpellFix = { field: string; message: string };
export type SpellReview = {
  spell: Spell;
  issues: SpellIssue[];
  fixes: SpellFix[];
};

const SCALARS: (keyof Spell)[] = [
  "level",
  "school",
  "classes",
  "casting_time",
  "ritual",
  "range",
  "components",
  "material",
  "duration",
  "concentration",
];
const LABEL: Partial<Record<keyof Spell, string>> = {
  level: "Level",
  school: "School",
  classes: "Classes",
  casting_time: "Casting time",
  range: "Range",
  components: "Components",
  material: "Material",
  duration: "Duration",
};

const key = (n: string) => n.toLowerCase().replace(/[^a-z]/g, "");
const show = (v: unknown) =>
  Array.isArray(v) ? v.join(", ") : v === null ? "(none)" : String(v);
const same = (a: unknown, b: unknown) =>
  JSON.stringify(a) === JSON.stringify(b);

/** OCR debris in running text: stray symbols and letters glued to digits. */
function junk(t: string): number {
  return (
    t.match(
      /[#|~^{}<>\\@§£¥]|\b\d+[a-ce-z]\w*|\b[a-z]+\d[a-z]*\b|\s[a-z]\s[a-z]\s/gi,
    ) ?? []
  ).length;
}

export type SpellReference = {
  source: string;
  spell: Spell;
  /** The reference is the same printing as the book (the SRD 5.2.1 and a 2024 book). */
  sameText?: boolean;
};

/** A reference from an SRD compendium entry (the 5e API's spell shape). */
export function toSpellReference(
  d: Record<string, unknown>,
  source: string,
): SpellReference {
  const names = (v: unknown) =>
    Array.isArray(v)
      ? v.map((c) => String((c as { name?: unknown }).name))
      : [];
  const text = String(d.description ?? d.desc ?? "");
  const split = text.split(
    /\n\s*(?=(?:Cantrip Upgrade|Using a Higher-Level Spell Slot)\.)/,
  );
  const conc = d.concentration === true;
  const dur = String(d.duration ?? "");
  return {
    source,
    spell: {
      name: String(d.name ?? ""),
      level: typeof d.level === "number" ? d.level : null,
      school: String((d.school as { name?: unknown })?.name ?? ""),
      classes: names(d.classes),
      casting_time: String(d.casting_time ?? ""),
      ritual: d.ritual === true,
      // A few SRD entries misprint "Component:" into the range.
      range: String(d.range ?? "").split(/\s*Components?:/i)[0],
      components: Array.isArray(d.components) ? d.components.map(String) : [],
      material: String(d.material ?? ""),
      duration:
        conc && !/^Concentration/i.test(dur) ? `Concentration, ${dur}` : dur,
      concentration: conc,
      description: split[0].replace(/\s+/g, " ").trim(),
      higher_level: (d.higher_level ? String(d.higher_level) : (split[1] ?? ""))
        .replace(/\s+/g, " ")
        .trim(),
    },
  };
}

const numbersOf = (t: string) => (t.match(/\d+d\d+|\d+/g) ?? []).join(" ");
const norm = (v: unknown) =>
  JSON.stringify(Array.isArray(v) ? [...v].map(String).sort() : v)
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");

type Read = { spell: Spell; bad: Set<string>; flags: SpellIssue[] };

function readOf(text: string, known: string[]): Read {
  const p = parseSpell(text);
  const issues = [...p.flags, ...checkSpell(p.spell, known)];
  return {
    spell: p.spell,
    flags: p.flags,
    bad: new Set(issues.filter((i) => i.field !== "name").map((i) => i.field)),
  };
}

export function reviewSpell(
  text: string,
  opts: {
    layerText?: string;
    sharpText?: string;
    knownNames?: string[];
    chosen?: Record<string, number>;
    /** The same spell as another printing has it (the SRD in the DM's compendium). */
    reference?: SpellReference;
  } = {},
): SpellReview {
  const known = opts.knownNames ?? [];
  const reads = [text, opts.layerText, opts.sharpText]
    .filter((t): t is string => !!t?.trim())
    .map((t) => readOf(t, known));
  // The read with the fewest problems leads.
  const order = reads
    .map((_, i) => i)
    .sort((a, b) => reads[a].bad.size - reads[b].bad.size);
  const lead = reads[order[0]];
  const spell: Spell = structuredClone(lead.spell);
  const fixes: SpellFix[] = [];
  const conflicts: SpellIssue[] = [];

  // The name: a read that spells a known spell exactly wins, written the known way.
  for (const r of reads) {
    const hit = known.find((n) => key(n) === key(r.spell.name));
    if (hit) {
      if (hit !== spell.name)
        fixes.push({
          field: "name",
          message: `Name read as "${spell.name}" is the known spell "${hit}".`,
        });
      spell.name = hit;
      break;
    }
  }

  if (reads.length > 1)
    for (const f of SCALARS) {
      const clean = reads.filter((r) => !r.bad.has(f) && r.spell[f] !== "");
      if (!clean.length) continue;
      const mine = spell[f];
      const leadClean = !lead.bad.has(f);
      const votes = (v: unknown) =>
        clean.filter((r) => same(r.spell[f], v)).length;
      if (!leadClean) {
        // The leader failed a check here: take a value that passes.
        const best = [...clean].sort(
          (a, b) => votes(b.spell[f]) - votes(a.spell[f]),
        )[0];
        (spell as Record<string, unknown>)[f] = structuredClone(best.spell[f]);
        fixes.push({
          field: f,
          message: `${LABEL[f] ?? f}: one read failed a check, so "${show(best.spell[f])}" from a read that passes was used.`,
        });
        continue;
      }
      const others = clean.filter((r) => !same(r.spell[f], mine));
      if (!others.length) continue;
      // Clean reads disagree: a majority settles it; a tie is the DM's.
      const alt = others[0].spell[f];
      if (votes(alt) > votes(mine)) {
        (spell as Record<string, unknown>)[f] = structuredClone(alt);
        fixes.push({
          field: f,
          message: `${LABEL[f] ?? f}: two reads agree on "${show(alt)}", so that was used.`,
        });
      } else if (votes(alt) === votes(mine) && typeof mine !== "boolean") {
        const v = structuredClone(alt);
        conflicts.push({
          field: f,
          message: `${LABEL[f] ?? f}: the reads disagree.`,
          fixOnly: true,
          choices: [
            { label: show(mine), apply: () => {} },
            {
              label: show(alt),
              apply: (x) => ((x as Record<string, unknown>)[f] = v),
            },
          ],
        });
      }
    }

  // Running text: the read with the least OCR debris.
  for (const f of ["description", "higher_level"] as const) {
    const texts = reads.map((r) => r.spell[f]).filter(Boolean);
    if (texts.length < 2) continue;
    const best = [...texts].sort((a, b) => junk(a) - junk(b))[0];
    if (best !== spell[f] && junk(best) < junk(spell[f])) spell[f] = best;
  }
  // Garbled dice: from another read of the same words, or the one die the glyph fits.
  for (const f of ["description", "higher_level"] as const) {
    const d = fixDice(
      spell[f],
      reads.map((r) => r.spell[f]).filter((t) => t && t !== spell[f]),
    );
    spell[f] = d.text;
    for (const m of d.fixed) fixes.push({ field: f, message: `A die ${m}.` });
  }

  // Another printing: a field we couldn't prove takes its value; a clean read that
  // differs, and text whose numbers differ, are the DM's one-tap pick.
  const ref = opts.reference?.spell;
  if (ref && sameEntry(spell.name, ref.name)) {
    const src = opts.reference!.source;
    const bad = new Set(checkSpell(spell, known).map((i) => i.field));
    for (const f of SCALARS) {
      const theirs = ref[f];
      if (theirs === "" || (Array.isArray(theirs) && !theirs.length)) continue;
      if (norm(theirs) === norm(spell[f])) continue;
      const v = structuredClone(theirs);
      if (bad.has(f) || conflicts.some((c) => c.field === f)) {
        (spell as Record<string, unknown>)[f] = v;
        for (let i = conflicts.length - 1; i >= 0; i--)
          if (conflicts[i].field === f) conflicts.splice(i, 1);
        fixes.push({
          field: f,
          message: `${LABEL[f] ?? f}: the read was unclear, so ${src}'s "${show(v)}" was used.`,
        });
      } else if (typeof theirs !== "boolean")
        conflicts.push({
          field: f,
          message: `${LABEL[f] ?? f} reads "${show(spell[f])}"; ${src} prints "${show(v)}".`,
          choices: [
            {
              label: `${show(v)} (${src})`,
              apply: (x) => ((x as Record<string, unknown>)[f] = v),
            },
            { label: `${show(spell[f])} (as read)`, apply: () => {} },
          ],
        });
    }
    const ours = numbersOf(`${spell.description} ${spell.higher_level}`);
    const wordsOf = (t: string) =>
      new Set(t.toLowerCase().match(/[a-z]{3,}/g) ?? []);
    const a = wordsOf(`${spell.description} ${spell.higher_level}`);
    const b = wordsOf(`${ref.description} ${ref.higher_level}`);
    const wordDiff =
      [...a].filter((w) => !b.has(w)).length +
      [...b].filter((w) => !a.has(w)).length;
    const numbersDiffer =
      ours !== numbersOf(`${ref.description} ${ref.higher_level}`);
    const differs = !!ref.description && (numbersDiffer || wordDiff > 2);
    // A 2024 printing whose header matches the SRD 5.2.1 field for field is the same
    // text, so the SRD's copy replaces the read; otherwise the DM picks.
    const headerAgrees = !conflicts.some((c) => c.message.includes(src));
    if (differs && opts.reference!.sameText && headerAgrees) {
      spell.description = ref.description;
      spell.higher_level = ref.higher_level;
      fixes.push({
        field: "description",
        message: numbersDiffer
          ? `The text was taken from ${src}, the same printing: the read differed in its numbers.`
          : `The text was taken from ${src}, the same printing: ${wordDiff} words were misread.`,
      });
    } else if (differs)
      conflicts.push({
        field: "description",
        message: numbersDiffer
          ? `The numbers in the text differ from ${src}'s copy.`
          : `${wordDiff} words in the text differ from ${src}'s copy.`,
        choices: [
          {
            label: `Use ${src}'s text`,
            apply: (x) => {
              x.description = ref.description;
              x.higher_level = ref.higher_level;
            },
          },
          { label: "Keep the text as read", apply: () => {} },
        ],
      });
  }

  const build = (s: Spell) => [
    ...conflicts,
    ...lead.flags.filter(
      (fl) => fl.field === "block" || !fixes.some((x) => x.field === fl.field),
    ),
    ...checkSpell(s, known),
  ];
  let issues = build(spell);
  const chosen = opts.chosen ?? {};
  const taken = issues.filter(
    (i) => chosen[i.message] !== undefined && i.choices?.[chosen[i.message]],
  );
  if (taken.length) {
    for (const i of taken) i.choices![chosen[i.message]].apply(spell);
    const msgs = new Set(taken.map((i) => i.message));
    const left = conflicts.filter((c) => !msgs.has(c.message));
    conflicts.length = 0;
    conflicts.push(...left);
    issues = build(spell).filter((i) => !msgs.has(i.message));
  }
  return { spell, issues, fixes };
}
