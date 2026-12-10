import Link from "next/link";
import type { ReactNode } from "react";
import { button, buttonQuiet } from "@/components/ui/styles";
import { LoreGrid } from "./lore-grid";
import { QuickLore } from "./recent-client";
import { typeDef } from "./registry";
import { FilterSelect } from "@/components/ui/filter-select";
import { tagGroups } from "@/components/ui/filter-groups";
import { tagClass } from "./tags";
import { EmptyState } from "@/components/ui/empty-state";
import { LORE_SHELVES, type Shelf } from "./shelves";

export type ListRow = { id: string; name: string; type: string; summary: string; tags: string[]; status: string };

/** Library browse view (F-01.06): filter by type and tag, newest edits first. */
export function LoreList({
  worldId,
  rows,
  type,
  shelf,
  tag,
  tags,
  counts,
  preview = false,
  known,
  portraits,
  base = `/w/${worldId}/lore`,
  keep = {},
  bar,
  extra,
}: {
  worldId: string;
  rows: ListRow[];
  type?: string;
  /** A Lore shelf from the rail: its name heads the page and the type list narrows to it. */
  shelf?: Shelf;
  tag?: string;
  tags: [string, number][];
  counts: Record<string, number>;
  /** Dev preview: bulk actions change the page only. */
  preview?: boolean;
  /** Every live entry in the world (PCs, threads, secrets too), so their favourites still show. */
  known?: { id: string; name: string; type: string }[];
  /** Where filter links point: the Lore page, or a preview page. */
  base?: string;
  /** Signed portrait thumbnails by entity id, shown on cards and in the gallery. */
  portraits?: Record<string, string>;
  /** Query values every filter link keeps (the Wiki's scope, campaign and search). */
  keep?: Record<string, string | undefined>;
  /** The Wiki bar (scope, search, View as players), under the title. */
  bar?: ReactNode;
  /** More results under the list (books and SRD matches in the Everything scope). */
  extra?: ReactNode;
}) {
  const href = (t?: string, g?: string) => {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries(keep)) if (v) p.set(k, v);
    if (shelf && !t) p.set("shelf", shelf.key);
    if (t) p.set("type", t);
    if (g) p.set("tag", g);
    const q = p.toString();
    return q ? `${base}?${q}` : base;
  };
  const kept = new URLSearchParams(Object.entries(keep).filter((e): e is [string, string] => !!e[1])).toString();
  const clearHref = kept ? `${base}?${kept}` : base;
  const total = Object.values(counts).reduce((a, b) => a + b, 0);
  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-3">
        <h1 className="flex flex-wrap items-center gap-2 text-2xl font-semibold tracking-tight">
          {type ? typeDef(type).plural : (shelf?.label ?? "Wiki")}
          {tag && (
            <span className={`${tagClass(tag)} rounded-full px-2.5 py-0.5 text-base font-medium`}>#{tag}</span>
          )}
        </h1>
        <div className="flex shrink-0 items-center gap-2">
          {!type && !tag && !shelf && (
            <Link href="/library" className={buttonQuiet}>
              Books and rules
            </Link>
          )}
          <Link href={`/w/${worldId}/lore/new${type || shelf ? `?type=${type ?? shelf!.types[0]}` : ""}`} className={button}>
            New {type || shelf ? typeDef(type ?? shelf!.types[0]).label : "entry"}
          </Link>
        </div>
      </div>
      {!type && !tag && !shelf && <p className="-mt-2 max-w-prose text-sm text-muted">Everything in your world: people, places, factions, gods and more. Search it, filter it, or add to it.</p>}
      {bar}
      {!type && !tag && !shelf && !keep.q && <QuickLore worldId={worldId} known={(known ?? rows).map((r) => ({ id: r.id, name: r.name, type: r.type }))} />}
      <div role="search" aria-label="Filter lore" className="grid grid-cols-2 gap-3 sm:flex sm:flex-wrap sm:items-end">
        <FilterSelect
          label="Type"
          className={tags.length ? "sm:w-64" : "col-span-2 sm:w-64"}
          value={type ?? ""}
          groups={[
            { options: [{ value: "", label: shelf ? `All ${shelf.label}` : "All types", count: shelf ? shelf.types.reduce((n, k) => n + (counts[k] ?? 0), 0) : total, href: href(undefined, tag) }] },
            // Same shelves as the + menu and the rail (choice 6).
            ...(shelf ? [shelf] : LORE_SHELVES).map((g) => ({
              label: g.label,
              options: g.types.map(typeDef).map((t) => ({ value: t.key, label: t.plural, count: counts[t.key] ?? 0, href: href(t.key, tag) })),
            })),
          ]}
        />
        {tags.length > 0 && (
          <FilterSelect
            label="Tag"
            className="sm:w-56"
            value={tag ?? ""}
            groups={[
              { options: [{ value: "", label: "Any tag", href: href(type) }] },
              ...tagGroups(tags).map((g) => ({
                label: g.label,
                options: g.tags.map(([t, n]) => ({ value: t, label: `#${t}`, count: n, href: href(type, t) })),
              })),
            ]}
          />
        )}
        {(type || tag || shelf) && (
          <Link href={clearHref} className="col-span-2 self-center text-sm text-muted underline-offset-2 hover:underline sm:col-span-1 sm:self-end sm:pb-2">
            Clear filters
          </Link>
        )}
      </div>
      {rows.length === 0 ? (
        <EmptyState
          icon="lore"
          title={total === 0 ? "This world has no lore yet" : keep.q ? "No pages match" : "Nothing here yet"}
          hint="Start with three NPCs and one place your players will visit next."
          action={
            <div className="flex flex-wrap justify-center gap-2">
              <Link href={`/w/${worldId}/lore/new?type=${type ?? "npc"}`} className={buttonQuiet}>
                New {typeDef(type ?? "npc").label}
              </Link>
              {!type && (
                <Link href={`/w/${worldId}/lore/new?type=location`} className={buttonQuiet}>
                  New {typeDef("location").label}
                </Link>
              )}
              {total === 0 && (
                <Link href={`/w/${worldId}/import`} className={buttonQuiet}>
                  Import notes
                </Link>
              )}
            </div>
          }
        />
      ) : (
        <LoreGrid key={rows.map((r) => r.id).join()} worldId={worldId} rows={rows} preview={preview} portraits={portraits} />
      )}
      {extra}
    </div>
  );
}
