// Printable table aids (F-09.05). Pure shaping, so it is unit-tested.

export type PrintKind = "tents" | "items" | "initiative" | "spells";

export const PRINT_KINDS: { key: PrintKind; label: string; blurb: string }[] = [
  { key: "tents", label: "NPC name tents", blurb: "Fold in half and stand it up; the name faces the players, notes face you." },
  { key: "initiative", label: "Initiative tents", blurb: "One per PC: name for the table, AC, HP and passive Perception on your side." },
  { key: "items", label: "Item cards", blurb: "Hand these over when the party finds something." },
  { key: "spells", label: "Spell cards", blurb: "SRD spells from the compendium, sized like playing cards." },
];

export type Row = { id: string; name: string; type: string; summary: string; fields: Record<string, string>; image?: string };

const plain = (t: string | undefined) => (t ?? "").replace(/@\[([^\]\n]{1,200})\]\([0-9a-f-]{36}\)/g, "$1").replace(/[*_`>#]/g, "").trim();

export function initials(name: string) {
  const parts = name.replace(/[^\p{L}\s'-]/gu, "").split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? "") + (parts.length > 1 ? parts.at(-1)![0] : "")).toUpperCase() || "?";
}

export type Tent = { id: string; front: string; sub: string; back: string[]; image?: string };

export function npcTent(r: Row): Tent {
  return {
    id: r.id,
    image: r.image,
    front: r.name,
    sub: r.fields.role || r.summary,
    back: [r.fields.want && `Wants: ${plain(r.fields.want)}`, r.fields.voice && `Voice: ${plain(r.fields.voice)}`, r.fields.like && `Plays like: ${plain(r.fields.like)}`].filter(Boolean) as string[],
  };
}

export function pcTent(r: Row): Tent {
  const stat = (label: string, v: string | undefined) => (v ? `${label} ${v}` : "");
  return {
    id: r.id,
    image: r.image,
    front: r.name,
    sub: [r.summary, r.fields.player && `played by ${r.fields.player}`].filter(Boolean).join(" · "),
    back: [[stat("AC", r.fields.ac), stat("HP", r.fields.hp_max), stat("Init", signed(r.fields.init)), stat("Passive", r.fields.passive)].filter(Boolean).join("   ")].filter(Boolean),
  };
}

const signed = (v: string | undefined) => {
  if (!v) return undefined;
  const n = Number(v);
  return Number.isFinite(n) ? (n >= 0 ? `+${n}` : String(n)) : v;
};

export type Card = { id: string; title: string; kicker: string; lines: [string, string][]; body: string; footer: string };

export function itemCard(r: Row): Card {
  return {
    id: r.id,
    title: r.name,
    kicker: [r.fields.rarity, "item"].filter(Boolean).join(" "),
    lines: [],
    body: plain(r.fields.does) || r.summary,
    footer: r.fields.does ? r.summary : "",
  };
}

type SpellData = {
  level?: number;
  school?: { name?: string };
  casting_time?: string;
  range?: string;
  components?: string[] | string;
  material?: string;
  duration?: string;
  concentration?: boolean;
  ritual?: boolean;
  description?: string;
  desc?: string[] | string;
  higher_level?: string[] | string;
};

const ORD = ["Cantrip", "1st", "2nd", "3rd", "4th", "5th", "6th", "7th", "8th", "9th"];

export function spellCard(entry: { id: string; name: string; summary?: string; data: unknown }): Card {
  const d = (entry.data ?? {}) as SpellData;
  const join = (v: string[] | string | undefined) => (Array.isArray(v) ? v.join("\n\n") : (v ?? ""));
  const level = typeof d.level === "number" ? d.level : null;
  const school = d.school?.name ?? "";
  const kicker = level === null ? (entry.summary ?? "") : level === 0 ? `${school} cantrip` : `${ORD[level]}-level ${school.toLowerCase()}`;
  const comps = Array.isArray(d.components) ? d.components.join(", ") : (d.components ?? "");
  const duration = [d.concentration && !/concentration/i.test(d.duration ?? "") ? "Concentration," : "", d.duration ?? ""].filter(Boolean).join(" ");
  return {
    id: entry.id,
    title: entry.name,
    kicker: `${kicker}${d.ritual ? " (ritual)" : ""}`,
    lines: (
      [
        ["Casting time", d.casting_time ?? ""],
        ["Range", d.range ?? ""],
        ["Components", comps + (d.material ? ` (${d.material})` : "")],
        ["Duration", duration],
      ] as [string, string][]
    ).filter(([, v]) => v),
    body: (d.description ?? join(d.desc)).trim(),
    footer: join(d.higher_level).trim(),
  };
}

/** Text over this many characters gets the small font so the card still fits. */
export function cardSize(c: Card): "normal" | "small" | "tiny" {
  const n = c.body.length + c.footer.length;
  return n > 900 ? "tiny" : n > 450 ? "small" : "normal";
}
