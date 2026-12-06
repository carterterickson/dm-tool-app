// A magic item selection to review: up to three reads merged like a spell's. The read
// with the fewest problems leads, the name snaps to a known item, garbled dice are
// repaired, and the SRD 5.2.1's copy settles the rest (or is offered as a tap).

import {
  checkItem,
  parseItem,
  type ItemIssue,
  type MagicItem,
} from "./parse-item";
import { sameEntry } from "./srd-names";
import { fixDice } from "./parse-spell";

export type ItemFix = { field: string; message: string };
export type ItemReview = {
  item: MagicItem;
  issues: ItemIssue[];
  fixes: ItemFix[];
};
export type ItemReference = {
  source: string;
  item: MagicItem;
  /** The reference is the same printing as the book (the SRD 5.2.1 and a 2024 book). */
  sameText?: boolean;
};

/** A reference from an SRD compendium entry (the 5e API's magic item shape). */
export function toItemReference(
  d: Record<string, unknown>,
  source: string,
): ItemReference {
  const desc = String(d.desc ?? "");
  const [first, ...rest] = desc.split(/\n/);
  return {
    source,
    item: {
      name: String(d.name ?? ""),
      category: first.trim(),
      rarity: String((d.rarity as { name?: unknown })?.name ?? ""),
      attunement: d.attunement === true,
      attunement_by: "",
      description: rest.join(" ").replace(/\s+/g, " ").trim(),
    },
  };
}

const key = (n: string) => n.toLowerCase().replace(/[^a-z]/g, "");
const flat = (t: string) => t.toLowerCase().replace(/[^a-z0-9]/g, "");
const numbersOf = (t: string) => (t.match(/\d+d\d+|\d+/g) ?? []).join(" ");
const junk = (t: string) =>
  (
    t.match(
      /[#|~^{}<>\\@§£¥]|\b\d+[a-ce-z]\w*|\b[a-z]+\d[a-z]*\b|\s[a-z]\s[a-z]\s/gi,
    ) ?? []
  ).length;

export function reviewItem(
  text: string,
  opts: {
    layerText?: string;
    sharpText?: string;
    knownNames?: string[];
    chosen?: Record<string, number>;
    reference?: ItemReference;
  } = {},
): ItemReview {
  const known = opts.knownNames ?? [];
  const reads = [text, opts.layerText, opts.sharpText]
    .filter((t): t is string => !!t?.trim())
    .map((t) => {
      const p = parseItem(t);
      const bad = new Set(
        [...p.flags, ...checkItem(p.item, known)]
          .filter((i) => i.field !== "name")
          .map((i) => i.field),
      );
      return { item: p.item, flags: p.flags, bad };
    });
  const lead = [...reads].sort((a, b) => a.bad.size - b.bad.size)[0];
  const item: MagicItem = structuredClone(lead.item);
  const fixes: ItemFix[] = [];
  const conflicts: ItemIssue[] = [];

  for (const r of reads) {
    const hit = known.find((n) => key(n) === key(r.item.name));
    if (hit) {
      if (hit !== item.name)
        fixes.push({
          field: "name",
          message: `Name read as "${item.name}" is the known item "${hit}".`,
        });
      item.name = hit;
      break;
    }
  }
  for (const f of ["category", "rarity"] as const)
    if (lead.bad.has(f)) {
      const ok = reads.find((r) => !r.bad.has(f) && r.item[f]);
      if (ok) {
        item[f] = ok.item[f];
        fixes.push({
          field: f,
          message: `${f === "category" ? "Item type" : "Rarity"}: one read failed a check, so "${ok.item[f]}" from a read that passes was used.`,
        });
      }
    }
  const texts = reads.map((r) => r.item.description).filter(Boolean);
  if (texts.length > 1) {
    const best = [...texts].sort((a, b) => junk(a) - junk(b))[0];
    if (junk(best) < junk(item.description)) item.description = best;
  }
  const d = fixDice(
    item.description,
    texts.filter((t) => t !== item.description),
  );
  item.description = d.text;
  for (const m of d.fixed)
    fixes.push({ field: "description", message: `A die ${m}.` });

  const ref = opts.reference?.item;
  if (ref && sameEntry(item.name, ref.name)) {
    const src = opts.reference!.source;
    const bad = new Set(checkItem(item, known).map((i) => i.field));
    // The SRD's type line drops the bracket a 2024 book prints ("Armor (Plate)").
    const sameType =
      flat(item.category).startsWith(flat(ref.category)) ||
      flat(ref.category).startsWith(flat(item.category));
    const sameRarity = flat(item.rarity) === flat(ref.rarity);
    for (const [f, same] of [
      ["category", sameType],
      ["rarity", sameRarity],
    ] as const) {
      if (same || !ref[f]) continue;
      const v = ref[f];
      if (bad.has(f)) {
        item[f] = v;
        fixes.push({
          field: f,
          message: `The read was unclear, so ${src}'s "${v}" was used.`,
        });
      } else
        conflicts.push({
          field: f,
          message: `${f === "category" ? "Item type" : "Rarity"} reads "${item[f]}"; ${src} prints "${v}".`,
          choices: [
            { label: `${v} (${src})`, apply: (x) => (x[f] = v) },
            { label: `${item[f]} (as read)`, apply: () => {} },
          ],
        });
    }
    if (ref.attunement !== item.attunement && !conflicts.length)
      conflicts.push({
        field: "attunement",
        message: ref.attunement
          ? `${src} says this item requires attunement; the read doesn't.`
          : `The read says this item requires attunement; ${src} doesn't.`,
        choices: [
          {
            label: ref.attunement ? "Requires attunement" : "No attunement",
            apply: (x) => (x.attunement = ref.attunement),
          },
          { label: "As read", apply: () => {} },
        ],
      });
    const words = (t: string) =>
      new Set(t.toLowerCase().match(/[a-z]{3,}/g) ?? []);
    const a = words(item.description);
    const b = words(ref.description);
    const wordDiff =
      [...a].filter((w) => !b.has(w)).length +
      [...b].filter((w) => !a.has(w)).length;
    const numbersDiffer =
      numbersOf(item.description) !== numbersOf(ref.description);
    if (ref.description && (numbersDiffer || wordDiff > 2)) {
      if (opts.reference!.sameText && sameType && sameRarity) {
        item.description = ref.description;
        fixes.push({
          field: "description",
          message: numbersDiffer
            ? `The text was taken from ${src}, the same printing: the read differed in its numbers.`
            : `The text was taken from ${src}, the same printing: ${wordDiff} words were misread.`,
        });
      } else
        conflicts.push({
          field: "description",
          message: numbersDiffer
            ? `The numbers in the text differ from ${src}'s copy.`
            : `${wordDiff} words in the text differ from ${src}'s copy.`,
          choices: [
            {
              label: `Use ${src}'s text`,
              apply: (x) => (x.description = ref.description),
            },
            { label: "Keep the text as read", apply: () => {} },
          ],
        });
    }
  }

  const build = (it: MagicItem) => [
    ...conflicts,
    ...lead.flags.filter((fl) => !fixes.some((x) => x.field === fl.field)),
    ...checkItem(it, known),
  ];
  let issues = build(item);
  const chosen = opts.chosen ?? {};
  const taken = issues.filter(
    (i) => chosen[i.message] !== undefined && i.choices?.[chosen[i.message]],
  );
  if (taken.length) {
    for (const i of taken) i.choices![chosen[i.message]].apply(item);
    const msgs = new Set(taken.map((i) => i.message));
    const left = conflicts.filter((c) => !msgs.has(c.message));
    conflicts.length = 0;
    conflicts.push(...left);
    issues = build(item).filter((i) => !msgs.has(i.message));
  }
  return { item, issues, fixes };
}
