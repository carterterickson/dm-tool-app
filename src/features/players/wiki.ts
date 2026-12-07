// Player wiki helpers (F-10.02). Pure: the server already filtered rows with player_wiki().
import type { Resolver } from "@/lib/markdown";
import type { Json } from "@/lib/supabase/types";
import type { WikiRow } from "@/lib/supabase/types-players";

export type { WikiRow };

export const playHref = (campaignId: string, path = "") => `/play/${campaignId}${path}`;
/** The key the browser keeps this campaign's recently viewed and favorites under (never a DM world's). */
export const playSeenKey = (campaignId: string) => `play-${campaignId}`;
export const wikiHref = (campaignId: string, id: string) => playHref(campaignId, `/wiki/${id}`);

/** Links to pages the player can see; everything else renders as plain text, never a hint. */
export function playerResolver(campaignId: string, rows: Pick<WikiRow, "id" | "name">[]): Resolver {
  const byId = new Map(rows.map((r) => [r.id, r]));
  return (id) => {
    const r = byId.get(id);
    return r ? { name: r.name, href: wikiHref(campaignId, id) } : undefined;
  };
}

/** Removes mention markup for entities the player can't see, keeping only the visible name. */
export function hideUnknownMentions(md: string, known: Set<string>): string {
  return md.replace(/@\[([^\]\n]{1,200})\]\(([0-9a-f-]{36})\)/g, (all, name: string, id: string) =>
    known.has(id) ? all : name,
  );
}

export function bodyText(body: Json): string {
  if (body && typeof body === "object" && !Array.isArray(body) && typeof body.md === "string") return body.md;
  return "";
}

export function fieldsOf(fields: Json): Record<string, string> {
  const out: Record<string, string> = {};
  if (fields && typeof fields === "object" && !Array.isArray(fields)) {
    for (const [k, v] of Object.entries(fields)) if (typeof v === "string") out[k] = v;
  }
  return out;
}

const STORY = new Set(["thread", "secret", "clue"]);

/** Wiki sections: lore types (not story or PCs) grouped by type, names sorted. */
export function groupByType(rows: WikiRow[]) {
  const groups = new Map<string, WikiRow[]>();
  for (const r of rows) {
    if (STORY.has(r.type) || r.type === "pc") continue;
    groups.set(r.type, [...(groups.get(r.type) ?? []), r]);
  }
  for (const list of groups.values()) list.sort((a, b) => a.name.localeCompare(b.name));
  return [...groups].sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0]));
}

/** "Recently learned" (T-10.02.03): reveals and updates since a moment, newest first. */
export function recentlyLearned(rows: WikiRow[], sinceIso: string | null, limit = 30) {
  const since = sinceIso ? Date.parse(sinceIso) : 0;
  return rows
    .map((r) => {
      const revealed = r.revealed_at ? Date.parse(r.revealed_at) : 0;
      const updated = Date.parse(r.updated_at);
      const at = Math.max(revealed, updated);
      return { row: r, at, kind: revealed >= since && revealed > 0 ? ("new" as const) : ("updated" as const) };
    })
    .filter((x) => x.at >= since && x.row.type !== "pc")
    .sort((a, b) => b.at - a.at)
    .slice(0, limit);
}

const QUEST_ORDER = ["hot", "open", "cooling", "resolved"];

/** Quest log (T-10.02.05): threads the party knows about, live ones first. Dropped ones hide. */
export function questLog(rows: WikiRow[]) {
  return rows
    .filter((r) => r.type === "thread" && r.status !== "dropped")
    .sort(
      (a, b) =>
        rank(QUEST_ORDER, a.status) - rank(QUEST_ORDER, b.status) || a.name.localeCompare(b.name),
    );
}

/** Secrets and clues the party has uncovered. */
export function discoveries(rows: WikiRow[]) {
  return rows.filter((r) => r.type === "secret" || r.type === "clue");
}

function rank(order: string[], v: string) {
  const i = order.indexOf(v);
  return i === -1 ? order.length - 1 : i;
}

export const TIER_LABEL: Record<string, string> = {
  hidden: "Hidden",
  name: "Name only",
  partial: "Partial",
  full: "Full",
};

/** Is this invite still usable? Mirrors invite_preview() for the DM's list. */
export function inviteState(i: { revoked_at: string | null; expires_at: string; uses: number; max_uses: number | null }, now = Date.now()) {
  if (i.revoked_at) return "revoked" as const;
  if (Date.parse(i.expires_at) <= now) return "expired" as const;
  if (i.max_uses !== null && i.uses >= i.max_uses) return "used up" as const;
  return "active" as const;
}
