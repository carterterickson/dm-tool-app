// One wiki, three scopes (Stage 9, flows workshop Q5/Q6/Q26). Pure, so unit-tested.

export const SCOPES = [
  { key: "campaign", label: "This campaign" },
  { key: "world", label: "This world" },
  { key: "everything", label: "Everything" },
] as const;
export type Scope = (typeof SCOPES)[number]["key"];

export function readScope(v: unknown, hasCampaign: boolean): Scope {
  const s = SCOPES.find((x) => x.key === v)?.key ?? "world";
  return s === "campaign" && !hasCampaign ? "world" : s;
}

type Row = { id: string; campaign_id?: string | null };

/**
 * What belongs to a campaign: entries made for it, entries its players have met there (a reveal
 * row), and entries those link to, one step out. World entries no campaign touched stay out.
 */
export function campaignScopeIds(
  rows: Row[],
  campaignId: string,
  met: string[],
  links: { source_id: string; target_id: string }[],
): Set<string> {
  const core = new Set<string>([...rows.filter((r) => r.campaign_id === campaignId).map((r) => r.id), ...met]);
  const out = new Set(core);
  for (const l of links) if (core.has(l.source_id)) out.add(l.target_id);
  const live = new Set(rows.map((r) => r.id));
  return new Set([...out].filter((id) => live.has(id)));
}

type Searchable = { name: string; summary?: string | null; tags?: string[]; aliases?: string[] | null; type?: string };

const norm = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "");

/** Every word must appear in the name, summary, aliases, tags or type. Name hits rank first. */
export function searchRows<T extends Searchable>(rows: T[], q: string): T[] {
  const words = norm(q).split(/\s+/).filter(Boolean);
  if (!words.length) return rows;
  const scored = rows.flatMap((r) => {
    const name = norm(r.name);
    const hay = [name, norm(r.summary ?? ""), ...(r.aliases ?? []).map(norm), ...(r.tags ?? []).map(norm), norm(r.type ?? "")].join(" ");
    if (!words.every((w) => hay.includes(w))) return [];
    const score = (name.startsWith(words[0]) ? 0 : 1) + (words.every((w) => name.includes(w)) ? 0 : 1);
    return [{ r, score }];
  });
  return scored.sort((a, b) => a.score - b.score || a.r.name.localeCompare(b.r.name)).map((x) => x.r);
}

/** Wiki URL with the scope, search, campaign and players view kept. Empty values drop out. */
export function wikiHref(base: string, p: Record<string, string | undefined>): string {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(p)) if (v) sp.set(k, v);
  const q = sp.toString();
  return q ? `${base}?${q}` : base;
}
