// Magic item entries (T-12.09.15): text read from a book page, in the shape the review
// screen and the database use. Both layouts:
//   2024: "Wondrous Item, Rare (Requires Attunement)" / "Armor (Plate Armor), Legendary"
//   2014: "Wondrous item, uncommon (requires attunement by a wizard)"
// Pure, so the review screen and the accuracy benchmark run the same steps.

import { cleanLine, editDistance, fixDigitLetters } from "./parse-statblock";
import { fixDice } from "./parse-spell";

export type MagicItem = {
  name: string;
  /** "Wondrous Item", "Armor (Plate Armor)", "Weapon (Any Simple or Martial)" … */
  category: string;
  /** "Rare", "Rarity Varies", "Uncommon (+1), Rare (+2), or Very Rare (+3)" … */
  rarity: string;
  attunement: boolean;
  /** Who can attune, when the book says ("by a Wizard"). */
  attunement_by: string;
  description: string;
};

export type ItemIssue = {
  field: keyof MagicItem | "block";
  message: string;
  fixOnly?: boolean;
  choices?: { label: string; apply: (s: MagicItem) => void }[];
};

export const ITEM_TYPES = [
  "wondrous item",
  "armor",
  "weapon",
  "ring",
  "rod",
  "staff",
  "wand",
  "potion",
  "scroll",
  "ammunition",
];
const RARITIES = [
  "common",
  "uncommon",
  "rare",
  "very rare",
  "legendary",
  "artifact",
  "rarity varies",
];

const titleCase = (s: string) =>
  s
    .toLowerCase()
    .replace(/(?<![a-z'])[a-z]/g, (c) => c.toUpperCase())
    // Small words stay lowercase inside a name ("Lantern of Quiet Stars").
    .replace(/(?<=\S )(Of|The|And|A|An|To|In|On|For|With)\b/g, (w) =>
      w.toLowerCase(),
    );

/** The item type that opens a type line, allowing one misread letter. */
function typeOf(word: string): string | null {
  const w = word
    .toLowerCase()
    .replace(/[^a-z ]/g, "")
    .trim();
  for (const t of ITEM_TYPES)
    if (w === t || (w.length >= 4 && editDistance(w, t) <= 1)) return t;
  return null;
}

/** Split at the first comma outside brackets: "Armor (Any Medium, Heavy), Rare". */
function splitType(l: string): [string, string] | null {
  let depth = 0;
  for (let i = 0; i < l.length; i++) {
    if (l[i] === "(") depth++;
    else if (l[i] === ")") depth = Math.max(0, depth - 1);
    else if (l[i] === "," && depth === 0)
      return [l.slice(0, i).trim(), l.slice(i + 1).trim()];
  }
  return null;
}

/** An item's type and rarity line, as it opens an entry. */
export function isItemTypeLine(l: string): boolean {
  const parts = splitType(l.trim());
  if (!parts) return false;
  const head = parts[0].replace(/\(.*$/, "").trim();
  if (!typeOf(head)) return false;
  // The rarity wrapped onto the next line: "Armor (Any Medium or Heavy),".
  if (!parts[1] && /,\s*$/.test(l)) return true;
  const r = parts[1]
    .replace(/\(requires attunement[^)]*\)?/i, "")
    .toLowerCase()
    .replace(/[^a-z ]/g, " ");
  return RARITIES.some((x) => r.includes(x));
}

export function parseItem(raw: string): {
  item: MagicItem;
  flags: ItemIssue[];
} {
  const flags: ItemIssue[] = [];
  const lines = raw
    .split(/\r?\n/)
    .map((l) => cleanLine(l, false))
    .filter(Boolean);
  const item: MagicItem = {
    name: "",
    category: "",
    rarity: "",
    attunement: false,
    attunement_by: "",
    description: "",
  };
  const ti = lines.findIndex((l, i) => i < 4 && isItemTypeLine(l));
  if (ti < 0) {
    flags.push({
      field: "category",
      message: "The item type and rarity line wasn't found.",
      fixOnly: true,
    });
    item.name = titleCase(lines[0] ?? "");
    item.description = lines.slice(1).join(" ");
    return { item, flags };
  }
  item.name = titleCase(
    lines
      .slice(0, ti)
      .join(" ")
      .replace(/[^A-Za-z' ,-]/g, " ")
      .replace(/\s*'+\s*([sS])\b/g, "'$1")
      .replace(/\s+/g, " ")
      .trim(),
  );
  // The type line can wrap while its attunement bracket is open.
  let end = ti;
  let typeLine = lines[ti];
  while (
    (typeLine.split("(").length > typeLine.split(")").length ||
      /(,|\bor|\bVery)\s*$/i.test(typeLine)) &&
    end + 1 < lines.length &&
    end < ti + 2
  )
    typeLine += " " + lines[++end];
  const [cat, rest] = splitType(typeLine)!;
  const head = cat.replace(/\(.*$/, "").trim();
  item.category = (
    titleCase(typeOf(head) ?? head) + cat.slice(head.length)
  ).trim();
  const att = rest.match(/\(\s*requires attunement\s*([^)]*)\)?\s*$/i);
  item.attunement = !!att;
  item.attunement_by = att ? att[1].trim() : "";
  item.rarity = titleCase(
    rest.replace(/\(\s*requires attunement[^)]*\)?\s*$/i, "").trim(),
  ).replace(/\bOr\b/g, "or");
  item.description = fixDigitLetters(
    lines
      .slice(end + 1)
      .join(" ")
      .replace(/(\w)- (\w)/g, "$1$2")
      .replace(/\b(\d+d) (\d+)\b/g, "$1$2")
      .replace(/\s+/g, " ")
      .trim(),
  ).replace(
    /(^|\s)O(?=(\s+(Hit Points|hit points|feet|foot)\b|-foot\b))/g,
    "$10",
  );
  return { item, flags };
}

/** Every check an item entry can be held to. */
export function checkItem(
  it: MagicItem,
  knownNames: string[] = [],
): ItemIssue[] {
  const out: ItemIssue[] = [];
  const add = (field: ItemIssue["field"], message: string, fixOnly = false) =>
    out.push({ field, message, ...(fixOnly ? { fixOnly: true } : {}) });
  if (!it.name) add("name", "Name is missing.", true);
  else if (knownNames.length) {
    const key = (n: string) => n.toLowerCase().replace(/[^a-z]/g, "");
    const k = key(it.name);
    if (!knownNames.some((n) => key(n) === k)) {
      const near = knownNames.filter(
        (n) => editDistance(key(n), k) <= Math.max(1, Math.floor(k.length / 6)),
      );
      if (near.length === 1)
        out.push({
          field: "name",
          message: `"${it.name}" isn't a known item; is it "${near[0]}"?`,
          choices: [
            { label: near[0], apply: (x) => (x.name = near[0]) },
            { label: `${it.name} (as read)`, apply: () => {} },
          ],
        });
    }
  }
  if (!it.category) add("category", "Item type is missing.", true);
  if (!it.rarity) add("rarity", "Rarity is missing.", true);
  else {
    const words = it.rarity
      .toLowerCase()
      .replace(/\([^)]*\)/g, " ")
      .replace(/\b(or|and)\b/g, ",")
      .split(/\s*,\s*/)
      .map((w) => w.trim())
      .filter(Boolean);
    const odd = words.filter((w) => !RARITIES.includes(w));
    if (odd.length) add("rarity", `Rarity "${it.rarity}" isn't a usual form.`);
  }
  if (!it.description) add("description", "Description is missing.", true);
  const bad = it.description.match(/\b\d+d(?!\d)|\b\d*d\d+(?!s\b)[A-Za-z]/);
  if (bad) add("description", `"${bad[0]}" isn't a readable die.`, true);
  for (const t of fixDice(it.description).unsure)
    add(
      "description",
      `"${t}" should be a die (like 2d6) but is unreadable.`,
      true,
    );
  return out;
}
