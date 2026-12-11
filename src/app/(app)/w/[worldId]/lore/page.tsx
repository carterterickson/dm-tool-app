import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { worldPortraits } from "@/features/assets/data";
import { entityIndex, listEntities, tagCounts } from "@/features/lore/data";
import { LoreList } from "@/features/lore/lore-list";
import { LORE_TYPES } from "@/features/lore/registry";
import { LORE_SHELVES, shelfByKey, shelfFor } from "@/features/lore/shelves";
import { getWorld } from "@/features/worlds/data";
import { searchLibrary } from "@/features/library/actions";
import { sharingCampaign } from "@/features/players/sharing";
import { wiki as playerWiki } from "@/features/players/data";
import { campaignScopeInputs } from "@/features/wiki/data";
import { PlayersView } from "@/features/wiki/players-view";
import { campaignScopeIds, readScope, searchRows } from "@/features/wiki/scope";
import { WikiBar } from "@/features/wiki/wiki-bar";
import { early } from "@/lib/early";
import { pageTitle } from "@/lib/site";

export const metadata: Metadata = { title: pageTitle("Wiki") };

type Props = PageProps<"/w/[worldId]/lore">;

export default function LorePage(props: Props) {
  return (
    <Lore {...props} />
  );
}

async function Lore({ params, searchParams }: Props) {
  const { worldId } = await params;
  const sp = await searchParams;
  const type = typeof sp.type === "string" ? sp.type : undefined;
  const tag = typeof sp.tag === "string" ? sp.tag : undefined;
  // A shelf (People & cultures, Places…) is a set of types; a type picked inside it wins.
  const shelf = type ? undefined : shelfByKey(typeof sp.shelf === "string" ? sp.shelf : undefined);
  // World-wide reads start now, alongside the world check.
  const allLoad = early(listEntities(worldId, { types: LORE_TYPES.map((t) => t.key) }));
  const indexLoad = early(type || tag || shelf ? Promise.resolve(undefined) : entityIndex(worldId));
  const portraitsLoad = worldPortraits(worldId).catch(() => ({}));
  const world = await getWorld(worldId);
  if (!world) notFound();
  const str = (v: unknown) => (typeof v === "string" ? v : "");
  const q = str(sp.q).trim().slice(0, 120);
  const live = world.campaigns.filter((c) => !c.archived_at);
  const campaign = sharingCampaign(world, sp.campaign) ?? null;
  const scope = readScope(sp.scope, !!campaign);
  const asPlayers = sp.as === "players" && !!campaign;
  const base = `/w/${worldId}/lore`;
  const bar = (
    <WikiBar
      base={base}
      scope={scope}
      q={q}
      campaign={campaign ? { id: campaign.id, name: campaign.name } : null}
      campaigns={live.map((c) => ({ id: c.id, name: c.name }))}
      asPlayers={asPlayers}
      keep={{ type, tag, shelf: shelf?.key }}
    />
  );
  // View as players: the rows come from player_wiki(), filtered in Postgres; nothing DM-only is loaded.
  if (asPlayers && campaign) {
    const [rows, all] = await Promise.all([playerWiki(campaign.id), allLoad]);
    const shown = searchRows(
      (rows ?? []).filter((r) => r.type !== "pc"),
      q,
    ).map((r) => ({ id: r.id, name: r.name, type: r.type, summary: r.summary, tier: r.tier, tags: r.tags }));
    return (
      <main className="flex w-full max-w-5xl flex-col gap-6 px-4 sm:px-8 py-6 xl:max-w-7xl">
        <h1 className="text-2xl font-semibold tracking-tight">Wiki</h1>
        {bar}
        <PlayersView campaign={{ id: campaign.id, name: campaign.name }} rows={shown} total={all.length} q={q} />
      </main>
    );
  }
  const [all, index, portraits, scoped, books] = await Promise.all([
    allLoad,
    indexLoad,
    portraitsLoad,
    scope === "campaign" && campaign ? campaignScopeInputs(worldId, campaign.id) : Promise.resolve(null),
    scope === "everything" && q ? searchLibrary(q).catch(() => []) : Promise.resolve([]),
  ]);
  const inScope = scoped && campaign ? campaignScopeIds(all, campaign.id, scoped.met, scoped.links) : null;
  const pool = inScope ? all.filter((r) => inScope.has(r.id)) : all;
  const counts: Record<string, number> = {};
  for (const r of pool) counts[r.type] = (counts[r.type] ?? 0) + 1;
  const rows = searchRows(
    pool.filter((r) => (!type || r.type === type) && (!shelf || shelf.types.includes(r.type)) && (!tag || r.tags.includes(tag))),
    q,
  );
  const extra =
    scope === "everything" ? (
      <section className="flex flex-col gap-2" aria-labelledby="books-h">
        <h2 id="books-h" className="eyebrow">
          Your books and the SRD{q ? ` (${books.length})` : ""}
        </h2>
        {q ? (
          books.length ? (
            <ul className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
              {books.map((b) => (
                <li key={b.id}>
                  <Link href={`/library/e/${b.id}`} className="flex h-full flex-col gap-1 rounded-lg border border-border bg-surface p-3 hover:border-accent">
                    <span className="flex items-center justify-between gap-2">
                      <span className="font-semibold">{b.name}</span>
                      <span className="shrink-0 text-xs text-muted">{b.kind === "magic_item" ? "Magic item" : b.kind === "spell" ? "Spell" : "Monster"}</span>
                    </span>
                    {b.summary && <span className="line-clamp-2 text-sm text-muted">{b.summary}</span>}
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted">No monsters, spells or items by that name.</p>
          )
        ) : (
          <Link href="/library" className="self-start rounded-lg border border-border bg-surface px-4 py-3 text-sm hover:border-accent">
            <span className="font-semibold">Books and rules</span>
            <span className="block text-muted">Monsters, spells and items from your books and the SRD. Search above to find them here.</span>
          </Link>
        )}
      </section>
    ) : undefined;
  return (
    <>
      <main className="flex w-full max-w-5xl flex-col gap-6 px-4 sm:px-8 py-6 xl:max-w-7xl">
        {/* Wiki pick C (card #569): the shelves as a list beside the entries, with counts. Phones use the Type dropdown. */}
        <div className="grid items-start gap-6 lg:grid-cols-[13rem_minmax(0,1fr)]">
          <ShelfList base={base} counts={counts} current={shelf?.key ?? (type ? shelfFor(type)?.key : undefined) ?? ""} keep={{ scope: scope === "world" ? undefined : scope, campaign: scope === "campaign" ? campaign?.id : undefined, q: q || undefined }} />
          <LoreList
            worldId={worldId}
            rows={rows}
            type={type}
            shelf={shelf}
            tag={tag}
            tags={tagCounts(pool)}
            counts={counts}
            known={index}
            portraits={portraits}
            keep={{ scope: scope === "world" ? undefined : scope, campaign: scope === "campaign" ? campaign?.id : undefined, q: q || undefined }}
            bar={bar}
            extra={extra}
          />
        </div>
        <Link href={`/w/${worldId}/import`} className="text-sm text-muted hover:underline">
          Bring in notes from Obsidian, Markdown or Google Docs
        </Link>
        <Link href={`/w/${worldId}/lore/graph`} className="text-sm text-muted hover:underline">
          Relationship graph: who is tied to whom
        </Link>
        <Link href={`/w/${worldId}/history`} className="text-sm text-muted hover:underline">
          Changes &amp; trash: what changed this week, and restore deleted entries
        </Link>
        <Link href={`/w/${worldId}/export`} className="text-sm text-muted hover:underline">
          Export this world (Markdown, JSON and files)
        </Link>
      </main>
    </>
  );
}

function ShelfList({ base, counts, current, keep }: { base: string; counts: Record<string, number>; current: string; keep: Record<string, string | undefined> }) {
  const link = (key?: string) => {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries(keep)) if (v) p.set(k, v);
    if (key) p.set("shelf", key);
    const qs = p.toString();
    return qs ? `${base}?${qs}` : base;
  };
  const total = Object.values(counts).reduce((a, b) => a + b, 0);
  const items = [{ key: "", label: "All entries", n: total }, ...LORE_SHELVES.map((s) => ({ key: s.key, label: s.label, n: s.types.reduce((n, t) => n + (counts[t] ?? 0), 0) }))];
  return (
    <nav aria-label="Shelves" className="hidden lg:sticky lg:top-20 lg:block">
      <ul className="flex flex-col gap-px">
        {items.map((i) => (
          <li key={i.key || "all"}>
            <Link
              href={link(i.key || undefined)}
              aria-current={i.key === current ? "page" : undefined}
              className={`flex items-center justify-between gap-2 rounded-md px-3 py-2 text-sm ${i.key === current ? "bg-accent-soft font-semibold text-text" : "text-muted hover:bg-surface-2 hover:text-text"}`}
            >
              <span>{i.label}</span>
              <span className="text-xs tabular-nums">{i.n}</span>
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
