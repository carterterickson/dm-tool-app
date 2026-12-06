// What changed between two versions of an entry (F-00.09). Pure, so it is unit-tested.
import { typeDef } from "@/features/lore/registry";

export type Snapshot = {
  name: string;
  type: string;
  summary: string;
  status: string;
  tags: string[];
  aliases: string[];
  visibility: string;
  md: string;
  fields: Record<string, string>;
  dmMd: string;
  dmFields: Record<string, string>;
};

const obj = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const str = (v: unknown) => (typeof v === "string" ? v : "");
const strs = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);
const strMap = (v: unknown) => Object.fromEntries(Object.entries(obj(v)).filter((e): e is [string, string] => typeof e[1] === "string" && e[1] !== ""));

/** Reads an entities row (as stored in a revision, or live) plus its DM-only body. */
export function snapshotOf(entity: unknown, secret: unknown): Snapshot {
  const e = obj(entity);
  const body = obj(e.body);
  const dm = obj(secret);
  return {
    name: str(e.name),
    type: str(e.type),
    summary: str(e.summary),
    status: str(e.status),
    tags: strs(e.tags),
    aliases: strs(e.aliases),
    visibility: str(e.visibility),
    md: str(body.md),
    fields: strMap(e.fields),
    dmMd: str(dm.md),
    dmFields: strMap(dm.fields),
  };
}

export type LineOp = { op: "same" | "add" | "del"; text: string };

/** Line diff by longest common subsequence. Long texts fall back to "all removed, all added". */
export function lineDiff(before: string, after: string): LineOp[] {
  const a = before ? before.split("\n") : [];
  const b = after ? after.split("\n") : [];
  if (a.length * b.length > 250_000) return [...a.map((text) => ({ op: "del" as const, text })), ...b.map((text) => ({ op: "add" as const, text }))];
  const n = a.length;
  const m = b.length;
  const dp: number[][] = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) dp[i][j] = a[i] === b[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
  const out: LineOp[] = [];
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (a[i] === b[j]) {
      out.push({ op: "same", text: a[i] });
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) out.push({ op: "del", text: a[i++] });
    else out.push({ op: "add", text: b[j++] });
  }
  while (i < n) out.push({ op: "del", text: a[i++] });
  while (j < m) out.push({ op: "add", text: b[j++] });
  return out;
}

export type Change = { label: string; before: string; after: string; dm?: boolean; lines?: LineOp[] };

/** Every field that differs between an old version and the current one, in reading order. */
export function diffSnapshots(before: Snapshot, after: Snapshot): Change[] {
  const out: Change[] = [];
  const add = (label: string, b: string, a: string, extra: Partial<Change> = {}) => {
    if (b !== a) out.push({ label, before: b, after: a, ...extra });
  };
  add("Name", before.name, after.name);
  add("Type", before.type ? typeDef(before.type).label : "", after.type ? typeDef(after.type).label : "");
  add("Summary", before.summary, after.summary);
  add("Status", before.status, after.status);
  add("Who can see it", before.visibility, after.visibility);
  add("Tags", before.tags.join(", "), after.tags.join(", "));
  add("Also called", before.aliases.join(", "), after.aliases.join(", "));
  const def = typeDef(after.type || before.type);
  const label = (k: string) => def.fields.find((f) => f.key === k)?.label ?? k;
  const order = (keys: string[]) => [...new Set(keys)].sort((x, y) => idx(x) - idx(y));
  const idx = (k: string) => {
    const i = def.fields.findIndex((f) => f.key === k);
    return i < 0 ? 999 : i;
  };
  for (const k of order([...Object.keys(before.fields), ...Object.keys(after.fields)])) add(label(k), before.fields[k] ?? "", after.fields[k] ?? "");
  if (before.md !== after.md) out.push({ label: "Text", before: before.md, after: after.md, lines: lineDiff(before.md, after.md) });
  for (const k of order([...Object.keys(before.dmFields), ...Object.keys(after.dmFields)])) add(label(k), before.dmFields[k] ?? "", after.dmFields[k] ?? "", { dm: true });
  if (before.dmMd !== after.dmMd) out.push({ label: "DM notes", before: before.dmMd, after: after.dmMd, dm: true, lines: lineDiff(before.dmMd, after.dmMd) });
  return out;
}

export type ActivityItem = { id: string; name: string; type: string; at: string; kind: "new" | "edited" | "deleted" };

/** "What changed this week": new and edited entries plus deletions, newest first. */
export function activity(
  live: { id: string; name: string; type: string; created_at: string; updated_at: string }[],
  deleted: { entity_id: string; name: string; type: string; created_at: string }[],
  sinceIso: string,
): ActivityItem[] {
  const items: ActivityItem[] = [
    ...live
      .filter((e) => e.updated_at >= sinceIso)
      .map((e) => ({ id: e.id, name: e.name, type: e.type, at: e.updated_at, kind: e.created_at >= sinceIso ? ("new" as const) : ("edited" as const) })),
    ...deleted.filter((d) => d.created_at >= sinceIso).map((d) => ({ id: d.entity_id, name: d.name, type: d.type, at: d.created_at, kind: "deleted" as const })),
  ];
  return items.sort((a, b) => b.at.localeCompare(a.at));
}

/** Groups activity by local day for display ("Today", "Yesterday", "Mon, Dec 1"). Run it in the browser so days are the reader's. */
export function byDay(items: ActivityItem[], now: Date | null) {
  const key = (d: Date) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
  const today = now ? key(now) : "";
  const yesterday = now ? key(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1)) : "";
  const groups = new Map<string, ActivityItem[]>();
  for (const it of items) {
    const d = new Date(it.at);
    const k = key(d);
    const label = k === today ? "Today" : k === yesterday ? "Yesterday" : d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
    groups.set(label, [...(groups.get(label) ?? []), it]);
  }
  return [...groups];
}
