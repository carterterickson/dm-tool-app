import { EmptyState } from "@/components/ui/empty-state";
import { LoreGrid } from "@/features/lore/lore-grid";
import { playHref, playSeenKey, TIER_LABEL } from "@/features/players/wiki";

type Row = { id: string; name: string; type: string; summary: string; tier: string; tags?: string[] };

/**
 * "View as players" (Stage 9, Q6): the same wiki, filtered by Postgres (player_wiki) to what this
 * campaign's players know. Nothing DM-only reaches this page; each card opens the player's page.
 */
export function PlayersView({ campaign, rows, total, q }: { campaign: { id: string; name: string }; rows: Row[]; total: number; q: string }) {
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
        // The same Cards / Gallery / Table views as the players' own wiki; tiers below "full" show as the status.
        <LoreGrid
          key={rows.map((r) => r.id).join()}
          worldId={playSeenKey(campaign.id)}
          linkBase={playHref(campaign.id, "/wiki")}
          readOnly
          rows={rows.map((r) => ({ id: r.id, name: r.name, type: r.type, summary: r.summary, tags: r.tags ?? [], status: r.tier !== "full" ? (TIER_LABEL[r.tier] ?? r.tier) : "" }))}
        />
      )}
    </div>
  );
}
