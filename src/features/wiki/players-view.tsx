import Link from "next/link";
import { EmptyState } from "@/components/ui/empty-state";
import { typeDef } from "@/features/lore/registry";
import { TIER_LABEL, wikiHref as playerPage } from "@/features/players/wiki";

type Row = { id: string; name: string; type: string; summary: string; tier: string };

/**
 * "View as players" (Stage 9, Q6): the same wiki, filtered by Postgres (player_wiki) to what this
 * campaign's players know. Nothing DM-only reaches this page; each card opens the player's page.
 */
export function PlayersView({ campaign, rows, total, q }: { campaign: { id: string; name: string }; rows: Row[]; total: number; q: string }) {
  const groups = new Map<string, Row[]>();
  for (const r of rows) groups.set(r.type, [...(groups.get(r.type) ?? []), r]);
  const sorted = [...groups].sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0]));
  return (
    <div className="flex flex-col gap-4" data-testid="players-view">
      <p className="rounded-lg border border-accent bg-accent-soft px-3 py-2 text-sm">
        You&apos;re seeing the wiki the way <strong>{campaign.name}</strong>&apos;s players do: {rows.length === 1 ? "1 page" : `${rows.length} pages`}
        {q ? " match your search" : ` of the ${total} in this world`}. Secrets and DM notes are left out by the server.
      </p>
      {rows.length === 0 ? (
        <EmptyState
          compact
          icon="lore"
          title={q ? "Nothing the players know matches" : "Players don't know anything yet"}
          hint="Turn on “Players know this” on a page, reveal it during Run, or share it after a session."
        />
      ) : (
        sorted.map(([type, list]) => (
          <section key={type} className="flex flex-col gap-2" aria-labelledby={`pv-${type}`}>
            <h2 id={`pv-${type}`} className="eyebrow">
              {typeDef(type).plural} ({list.length})
            </h2>
            <ul className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
              {list.map((r) => (
                <li key={r.id}>
                  <Link href={playerPage(campaign.id, r.id)} className="flex h-full flex-col gap-1 rounded-lg border border-border bg-surface p-3 hover:border-accent">
                    <span className="flex items-center justify-between gap-2">
                      <span className="font-semibold">{r.name}</span>
                      {r.tier !== "full" && <span className="shrink-0 rounded-full border border-border px-2 py-0.5 text-xs text-muted">{TIER_LABEL[r.tier] ?? r.tier}</span>}
                    </span>
                    {r.summary && <span className="line-clamp-2 text-sm text-muted">{r.summary}</span>}
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))
      )}
    </div>
  );
}
