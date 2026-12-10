import { SAVES_LINE_MAX } from "@/features/players/aids";

// Party quick stats (T-12.07.01): the numbers the party strip and initiative need.

export const STAT_KEYS = [
  { key: "ac", label: "AC", short: "AC" },
  { key: "hp_max", label: "Max HP", short: "HP" },
  { key: "init", label: "Initiative", short: "Init" },
  { key: "passive", label: "Passive Perception", short: "PP" },
  { key: "passive_insight", label: "Passive Insight", short: "Ins" },
  { key: "passive_investigation", label: "Passive Investigation", short: "Inv" },
  { key: "speed", label: "Speed", short: "Spd" },
  { key: "saves", label: "Saves", short: "Saves" },
] as const;

export type StatKey = (typeof STAT_KEYS)[number]["key"];
export type Stats = Partial<Record<StatKey, string>>;

const ALIASES: [RegExp, StatKey][] = [
  [/^(?:ac|armou?r(?: class)?)$/i, "ac"],
  [/^(?:hp|max ?hp|hit points?)$/i, "hp_max"],
  [/^(?:init|initiative)$/i, "init"],
  [/^(?:pp|perception|passive(?: perception)?)$/i, "passive"],
  [/^(?:ins|insight|passive insight)$/i, "passive_insight"],
  [/^(?:inv|investigation|passive investigation)$/i, "passive_investigation"],
  [/^(?:spd|speed|walk)$/i, "speed"],
];

const toNum = (n: string) => Number(n.replace("−", "-"));
const signed = (n: string) => {
  const v = toNum(n);
  return Number.isFinite(v) ? String(v) : "";
};

/** Reads "AC 18, HP 31, Init +1, PP 13, Speed 30 ft, Saves Str +5 Con +4". Unknown bits are ignored. */
export function parseStats(text: string): Stats {
  const out: Stats = {};
  const saves = text.match(/\bsaves?\b[:\s]*((?:(?:str|dex|con|int|wis|cha)\s*[+−-]?\d{1,2}[\s,;]*)+)/i);
  if (saves) {
    out.saves = [...saves[1].matchAll(/(str|dex|con|int|wis|cha)\s*([+−-]?\d{1,2})/gi)]
      .map((m) => {
        const v = toNum(m[2]);
        return `${m[1][0].toUpperCase()}${m[1].slice(1).toLowerCase()} ${v >= 0 ? "+" : ""}${v}`;
      })
      .join(", ");
  }
  const rest = saves ? text.replace(saves[0], " ") : text;
  for (const m of rest.matchAll(/([a-z][a-z ]{0,24}?)\s*[:=]?\s*([+−-]?\d{1,3})(?:\s*ft\.?)?/gi)) {
    const label = m[1].trim();
    const key = ALIASES.find(([re]) => re.test(label))?.[1];
    if (key && out[key] === undefined) out[key] = signed(m[2]);
  }
  return out;
}

export type PasteRow = { name: string; id: string | null; stats: Stats };

const norm = (s: string) =>
  s
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .trim()
    .toLowerCase();

/** One PC per line: "Name: stats", "Name - stats" or "Name | stats". Names match PCs ignoring case and accents. */
export function parseParty(text: string, pcs: { id: string; name: string }[]): PasteRow[] {
  const byName = new Map(pcs.map((p) => [norm(p.name), p.id]));
  const firstNames = new Map(pcs.map((p) => [norm(p.name).split(/\s+/)[0], p.id]));
  return text
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l) => {
      const m = l.match(/^([^:|–—-]{1,80}?)\s*[:|–—-]\s*(.+)$/);
      if (!m) return null;
      const name = m[1].trim();
      const id = byName.get(norm(name)) ?? firstNames.get(norm(name).split(/\s+/)[0]) ?? null;
      return { name, id, stats: parseStats(m[2]) };
    })
    .filter((r): r is PasteRow => !!r && Object.keys(r.stats).length > 0);
}

/** Clean values to save: numbers stay whole numbers, saves stay short text, blanks clear the field. */
export function cleanStats(s: Stats): Record<string, string> {
  const out: Record<string, string> = {};
  for (const { key } of STAT_KEYS) {
    const v = (s[key] ?? "").trim();
    if (key === "saves") out[key] = v.slice(0, SAVES_LINE_MAX);
    else out[key] = /^[+−-]?\d{1,3}$/.test(v) ? signed(v) : "";
  }
  return out;
}
