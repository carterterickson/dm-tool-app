"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import { button, input } from "@/components/ui/styles";
import { FilterSelect } from "@/components/ui/filter-select";
import { tagGroups } from "@/components/ui/filter-groups";
import { matchesQuery } from "@/features/assets/files";
import { EmptyState } from "@/components/ui/empty-state";
import { groupByScale, mapScale, SCALES } from "./scale";
import { drillsIn, mapTree } from "./tree";

export type MapCardRow = {
  id: string;
  name: string;
  kind: string;
  tags: string[];
  thumbUrl: string | null;
  /** The DM's pick from the map's side panel; guessed from the name when unset. */
  scale?: string | null;
  /** The bigger map this one sits inside. */
  parentId?: string | null;
};

const sizeLabel = (m: MapCardRow) =>
  SCALES.find((s) => s.key === mapScale(m))?.label ?? "";

/**
 * Map library (F-08.07). Starts on the biggest map, with the maps inside it below; a click
 * opens that map's own view, and so on down to rooms. Search and tags show a flat list instead.
 * New maps come from images in Assets.
 */
export function MapGallery({
  maps,
  basePath,
  galleryPath = basePath,
  focus,
  session,
  assetsHref,
  action,
}: {
  /** Replaces the "Upload a map" link (the app passes the New map button). */
  action?: ReactNode;
  maps: MapCardRow[];
  /** Map pages live at basePath/<id>. */
  basePath: string;
  /** This page, for ?in=<id>. */
  galleryPath?: string;
  /** ?in=: the map whose view is open. Defaults to the biggest map. */
  focus?: string;
  session?: string;
  assetsHref: string;
}) {
  const s = session ? `s=${session}` : "";
  const mapHref = (id: string) => `${basePath}/${id}${s ? `?${s}` : ""}`;
  const inHref = (id: string | null) =>
    id
      ? `${galleryPath}?in=${id}${s ? `&${s}` : ""}`
      : `${galleryPath}${s ? `?${s}` : ""}`;
  const [q, setQ] = useState("");
  const [tag, setTag] = useState<string | null>(null);
  const tagCount = new Map<string, number>();
  for (const m of maps) for (const t of m.tags) tagCount.set(t, (tagCount.get(t) ?? 0) + 1);
  const tags = [...tagCount];
  const searching = !!q || !!tag;
  const shown = maps.filter(
    (m) =>
      (!tag || m.tags.includes(tag)) &&
      (!q || matchesQuery({ ...m, folder: "" }, q)),
  );
  const tree = mapTree(maps);
  const here = (focus && tree.byId.get(focus)) || tree.top;
  const atTop = !!here && here.id === tree.top?.id;
  const cardHref = (m: MapCardRow) =>
    drillsIn(m, tree.children(m.id).length) ? inHref(m.id) : mapHref(m.id);
  const card = (m: MapCardRow) => (
    <li key={m.id}>
      <MapCard m={m} href={cardHref(m)} inside={tree.children(m.id).length} />
    </li>
  );

  return (
    <main className="mx-auto flex w-full max-w-[96rem] flex-col gap-4 px-4 py-6 lg:px-8">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="eyebrow">
            {maps.length} {maps.length === 1 ? "map" : "maps"}
          </p>
          <h1 className="text-2xl font-semibold tracking-tight">Maps</h1>
          <p className="text-sm text-muted">
            {session
              ? "Pick a map for tonight’s session. Fog and tokens are saved per session."
              : "Start at the world and open your way down to a single room."}
          </p>
        </div>
        {action ?? (
          <Link href={assetsHref} className={button}>
            Upload a map
          </Link>
        )}
      </header>
      {maps.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <input
            className={`${input} sm:max-w-xs`}
            type="search"
            aria-label="Search maps"
            placeholder="Search all maps"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
          {tags.length > 0 && (
            <FilterSelect
              label="Tag"
              hideLabel
              className="w-full sm:w-52"
              value={tag ?? ""}
              onChange={(v) => setTag(v || null)}
              groups={[
                { options: [{ value: "", label: "All tags" }] },
                ...tagGroups(tags).map((g) => ({
                  label: g.label,
                  options: g.tags.map(([t, n]) => ({ value: t, label: t, count: n })),
                })),
              ]}
            />
          )}
        </div>
      )}

      {!maps.length && (
        <EmptyState
          icon="map"
          title="No maps yet"
          hint={action ? "Press “New map” to import one, build one here, or paint one with AI." : "Upload an image in Assets, then press “Make battle map”."}
        />
      )}

      {searching &&
        (shown.length ? (
          groupByScale(shown).map((g) => (
            <Group
              key={g.key}
              id={g.key}
              title={g.plural}
              count={g.maps.length}
            >
              {g.maps.map(card)}
            </Group>
          ))
        ) : (
          <p className="text-sm text-muted">Nothing matches.</p>
        ))}

      {!searching && here && (
        <>
          {!atTop && (
            <nav
              aria-label="Map path"
              className="flex flex-wrap items-center gap-1 text-sm"
            >
              <Link href={inHref(null)} className="text-muted hover:underline">
                All maps
              </Link>
              {tree.trail(here.id).map((m) => (
                <span key={m.id} className="flex items-center gap-1">
                  <span className="text-muted" aria-hidden>
                    ›
                  </span>
                  {m.id === here.id ? (
                    <span aria-current="page" className="font-medium">
                      {m.name}
                    </span>
                  ) : (
                    <Link
                      href={inHref(m.id)}
                      className="text-muted hover:underline"
                    >
                      {m.name}
                    </Link>
                  )}
                </span>
              ))}
            </nav>
          )}
          <Hero m={here} href={mapHref(here.id)} />
          {tree.children(here.id).length > 0 ? (
            groupByScale(tree.children(here.id)).map((g) => (
              <Group
                key={g.key}
                id={`in-${g.key}`}
                title={`${g.plural} in ${here.name}`}
                count={g.maps.length}
              >
                {g.maps.map(card)}
              </Group>
            ))
          ) : (
            <p className="rounded-lg border border-dashed border-border px-4 py-3 text-sm text-muted">
              No smaller maps are filed inside {here.name} yet. Pin one on this
              map, or pick “Sits inside” in a smaller map’s side panel.
            </p>
          )}
          {atTop && tree.roots.length > 1 && (
            <Group
              id="unplaced"
              title="Not placed on a bigger map yet"
              count={tree.roots.length - 1}
            >
              {tree.roots.filter((m) => m.id !== here.id).map(card)}
            </Group>
          )}
        </>
      )}
    </main>
  );
}

function Group({
  id,
  title,
  count,
  children,
}: {
  id: string;
  title: string;
  count: number;
  children: React.ReactNode;
}) {
  return (
    <section aria-labelledby={`maps-${id}`} className="flex flex-col gap-2">
      <h2 id={`maps-${id}`} className="eyebrow">
        {title}{" "}
        <span className="font-normal text-muted tabular-nums">{count}</span>
      </h2>
      <ul
        className="grid gap-2 lg:grid-cols-2 2xl:grid-cols-3"
        aria-label={title}
      >
        {children}
      </ul>
    </section>
  );
}

/** The open map, big, with the way into its full view. */
function Hero({ m, href }: { m: MapCardRow; href: string }) {
  return (
    <section
      aria-label={m.name}
      className="relative overflow-hidden rounded-xl border border-border bg-surface-2"
    >
      <Link href={href} className="group block h-[min(56vh,38rem)] min-h-64">
        {m.thumbUrl ? (
          // eslint-disable-next-line @next/next/no-img-element -- signed Storage URLs
          <img
            src={m.thumbUrl}
            alt=""
            className="absolute inset-0 size-full object-cover transition-transform duration-500 group-hover:scale-[1.01]"
          />
        ) : (
          <span className="hatch absolute inset-0" aria-hidden />
        )}
        <span
          className="absolute inset-x-0 bottom-0 h-40 bg-gradient-to-t from-black/75 to-transparent"
          aria-hidden
        />
      </Link>
      <div className="pointer-events-none absolute inset-x-0 bottom-0 flex flex-wrap items-end justify-between gap-3 p-4 text-white lg:p-6">
        <div className="flex min-w-0 flex-col gap-0.5">
          <span className="text-xs font-semibold tracking-wide uppercase opacity-85">
            {sizeLabel(m)}
            {m.kind === "battle" && " · Battle map"}
          </span>
          <h2 className="text-2xl font-semibold tracking-tight lg:text-3xl">
            {m.name}
          </h2>
          {m.tags.length > 0 && (
            <span className="text-sm opacity-85">{m.tags.join(" · ")}</span>
          )}
        </div>
        <Link href={href} className={`${button} pointer-events-auto`}>
          Open map
        </Link>
      </div>
    </section>
  );
}

/** One map as a list row: small picture on the left, name and what it is beside it. */
function MapCard({
  m,
  href,
  inside,
}: {
  m: MapCardRow;
  href: string;
  inside: number;
}) {
  const opens = href.includes("?in=") || href.includes("&in=");
  return (
    <Link
      href={href}
      className="group flex items-center gap-3 rounded-lg border border-border bg-surface p-2 pr-3 transition-colors hover:border-accent"
    >
      <span className="relative h-14 w-20 shrink-0 overflow-hidden rounded-md border border-border bg-surface-2">
        {m.thumbUrl ? (
          // eslint-disable-next-line @next/next/no-img-element -- signed Storage URLs
          <img
            src={m.thumbUrl}
            alt=""
            className="absolute inset-0 size-full object-cover"
            loading="lazy"
          />
        ) : (
          <span className="hatch absolute inset-0" aria-hidden />
        )}
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="truncate font-semibold">{m.name}</span>
        <span className="truncate text-xs text-muted">
          {[sizeLabel(m), m.kind === "battle" ? "Battle map" : "", ...m.tags]
            .filter(Boolean)
            .join(" · ")}
        </span>
      </span>
      {inside > 0 && (
        <span className="shrink-0 rounded-full bg-surface-2 px-2 py-0.5 text-xs text-muted tabular-nums">
          {inside} inside
        </span>
      )}
      <span className="shrink-0 text-muted group-hover:text-text" aria-hidden>
        {opens ? "›" : "↗"}
      </span>
    </Link>
  );
}
