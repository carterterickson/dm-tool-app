// Books and rules, browsable (Carter's note #480): every shelf of the free rules laid out in
// named groups, so a player can scroll to what they want instead of typing a search.
// Pure, so the page and its tests share one grouping.

export type BrowseRow = {
  id: string;
  kind: string;
  name: string;
  level: number | null;
  category: string | null;
  rarity: string | null;
};

export type BrowseItem = { id: string; name: string; meta: string };
export type BrowseGroup = { label: string; items: BrowseItem[] };
export type BrowseShelf = {
  kind: string;
  label: string;
  count: number;
  groups: BrowseGroup[];
};

/** Group names in the order they show, per shelf. Anything unlisted lands in "Other". */
const RULE_GROUPS: Record<string, string> = {
  Skill: "Skills",
  "Damage type": "Damage types",
  "Weapon property": "Weapon properties",
  "Weapon mastery": "Weapon mastery",
};

const EQUIPMENT_GROUPS: Record<string, string> = {
  "Adventuring Gear": "Adventuring gear",
  Armor: "Armor",
  "Melee Weapons": "Simple weapons",
  "Ranged Weapons": "Simple weapons",
  "Martial Melee Weapons": "Martial weapons",
  "Martial Ranged Weapons": "Martial weapons",
  "Martial Weapons": "Martial weapons",
  Ammunition: "Ammunition",
  "Artisan's Tools": "Tools",
  "Other Tools": "Tools",
  "Gaming Sets": "Tools",
  "Musical Instruments": "Musical instruments",
  "Arcane Foci": "Spellcasting foci",
  "Druidic Foci": "Spellcasting foci",
  "Holy Symbols": "Spellcasting foci",
  Poison: "Poisons",
};
const EQUIPMENT_ORDER = [
  "Adventuring gear",
  "Armor",
  "Simple weapons",
  "Martial weapons",
  "Ammunition",
  "Tools",
  "Musical instruments",
  "Spellcasting foci",
  "Poisons",
];

const MAGIC_ORDER = [
  "Wondrous items",
  "Armor",
  "Weapons",
  "Potions",
  "Rings",
  "Rods",
  "Scrolls",
  "Staffs",
  "Wands",
];

const FEAT_GROUPS: Record<string, string> = {
  origin: "Origin feats",
  general: "General feats",
  "fighting-style": "Fighting styles",
  "epic-boon": "Epic boons",
};

const sentence = (s: string) =>
  s ? s.charAt(0).toUpperCase() + s.slice(1).toLowerCase() : s;

/** "very rare" stays; "uncommon (+1), rare (+2), or very rare (+3)" reads "varies". */
export function shortRarity(r: string | null): string {
  if (!r) return "";
  const t = r.trim().toLowerCase();
  return /[(,]| or /.test(t) || t === "rarity varies" ? "varies" : t;
}

const levelLabel = (n: number | null) =>
  n === null ? "Other spells" : n === 0 ? "Cantrips" : `Level ${n}`;

function groupOf(kind: string, r: BrowseRow): string {
  switch (kind) {
    case "spell":
      return levelLabel(r.level);
    case "rule":
      return (r.category && RULE_GROUPS[r.category]) ?? "Other rules";
    case "equipment":
      return (r.category && EQUIPMENT_GROUPS[r.category]) ?? "Other gear";
    case "magic_item":
      return r.category ? sentence(r.category) : "Other items";
    case "feat":
      return (r.category && FEAT_GROUPS[r.category]) ?? "Other feats";
    default:
      return "";
  }
}

function orderOf(kind: string, label: string): number {
  const list =
    kind === "spell"
      ? ["Cantrips", ...Array.from({ length: 9 }, (_, i) => `Level ${i + 1}`)]
      : kind === "rule"
        ? Object.values(RULE_GROUPS)
        : kind === "equipment"
          ? EQUIPMENT_ORDER
          : kind === "magic_item"
            ? MAGIC_ORDER
            : kind === "feat"
              ? Object.values(FEAT_GROUPS)
              : [];
  const i = list.indexOf(label);
  return i === -1 ? list.length : i;
}

/** One shelf's rows, A to Z inside named groups (spells by level, gear by type…). */
export function shelfGroups(kind: string, rows: BrowseRow[]): BrowseGroup[] {
  const seen = new Set<string>();
  const by = new Map<string, BrowseItem[]>();
  const sorted = [...rows].sort((a, b) => a.name.localeCompare(b.name));
  for (const r of sorted) {
    const key = r.name.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    const label = groupOf(kind, r);
    const meta = kind === "magic_item" ? shortRarity(r.rarity) : "";
    const list = by.get(label) ?? [];
    list.push({ id: r.id, name: r.name, meta });
    by.set(label, list);
  }
  return [...by.entries()]
    .map(([label, items]) => ({ label, items }))
    .sort(
      (a, b) =>
        orderOf(kind, a.label) - orderOf(kind, b.label) ||
        a.label.localeCompare(b.label),
    );
}

export function browseShelves(
  shelves: { kind: string; label: string }[],
  rows: BrowseRow[],
): BrowseShelf[] {
  return shelves.flatMap((s) => {
    const groups = shelfGroups(
      s.kind,
      rows.filter((r) => r.kind === s.kind),
    );
    const count = groups.reduce((n, g) => n + g.items.length, 0);
    return count ? [{ kind: s.kind, label: s.label, count, groups }] : [];
  });
}

/** In-page anchor for a shelf or one of its groups. */
export const shelfAnchor = (kind: string, group?: string) =>
  `shelf-${kind}${group ? `-${group.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/-$/, "")}` : ""}`;
