import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/ui/page-skeleton";
import { FilterSelect } from "@/components/ui/filter-select";
import { KIND_LABEL } from "@/features/compendium/entry";
import { loadPlay } from "@/features/players/load";
import { PlayerShell } from "@/features/players/player-shell";
import {
  readRuleKind,
  RULE_SHELVES,
  rulesBrowse,
  searchRules,
  type RuleHit,
} from "@/features/players/rules";
import { RuleSearch } from "@/features/players/rule-search";
import {
  browseShelves,
  shelfAnchor,
  type BrowseShelf,
} from "@/features/players/rules-browse";
import { ShelfJump } from "@/features/players/shelf-jump";
import { bodyText, playHref, wikiHref } from "@/features/players/wiki";
import { getPack } from "@/features/systems";
import { pageTitle } from "@/lib/site";
import type { CompendiumKind } from "@/lib/supabase/types";

export const metadata: Metadata = { title: pageTitle("Books and rules") };

type Props = PageProps<"/play/[campaignId]/rules">;

export default function Page(props: Props) {
  return (
    <Suspense fallback={<PageSkeleton label="Loading…" />}>
      <Rules {...props} />
    </Suspense>
  );
}

/**
 * Books and rules for players: a search with suggestions as you type, house rules, then every shelf
 * of the free rules laid out in named groups to scroll through (Carter's note #480).
 */
async function Rules({ params, searchParams }: Props) {
  const { campaignId } = await params;
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.slice(0, 60) : "";
  const kind = readRuleKind(sp.kind);
  const { campaign, rows } = await loadPlay(campaignId);
  const base = playHref(campaignId, "/rules");
  // The campaign's game system (its World rules entry, when players can see it; 5e otherwise).
  const setting = rows.find((r) => r.type === "setting");
  const pack = getPack(
    (setting?.fields as Record<string, string> | null)?.system,
  );
  const allLabel = `All ${pack.name} rules`;
  const house = rows
    .filter((r) => r.type === "house_rule")
    .sort((a, b) => a.name.localeCompare(b.name));
  const [hits, browse] = await Promise.all([
    q ? searchRules(q, kind) : Promise.resolve([]),
    q ? Promise.resolve([]) : rulesBrowse(),
  ]);
  const shelves = browseShelves(
    kind ? RULE_SHELVES.filter((s) => s.kind === kind) : RULE_SHELVES,
    browse,
  );
  const shelfHref = (k: string) =>
    `${base}?kind=${k}${q ? `&q=${encodeURIComponent(q)}` : ""}`;
  const search = (
    <form action={base} role="search" className="flex flex-col gap-2">
      {kind && <input type="hidden" name="kind" value={kind} />}
      <RuleSearch base={base} entryBase={base} defaultValue={q} kind={kind} />
    </form>
  );
  return (
    <PlayerShell
      campaign={campaign}
      tab="wiki"
      back={{ href: playHref(campaignId, "/wiki"), label: "Wiki" }}
    >
      <div className="flex flex-col gap-4">
        <h1 className="text-2xl font-semibold tracking-tight">
          Books and rules
        </h1>
        {q && (
          <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_16rem] sm:items-end">
            {search}
            <FilterSelect
              label="Shelf"
              className="sm:w-64"
              value={kind ?? ""}
              groups={[
                {
                  options: [
                    {
                      value: "",
                      label: allLabel,
                      href: `${base}?q=${encodeURIComponent(q)}`,
                    },
                    ...RULE_SHELVES.map((s) => ({
                      value: s.kind,
                      label: s.label,
                      href: shelfHref(s.kind),
                    })),
                  ],
                },
              ]}
            />
          </div>
        )}
        {q ? (
          <Hits
            campaignId={campaignId}
            hits={hits}
            empty={`Nothing in the rules matches “${q}”.`}
          />
        ) : (
          <div className="grid gap-6 lg:grid-cols-[12rem_minmax(0,1fr)] lg:items-start">
            <nav
              aria-label="Shelves"
              className="hidden lg:sticky lg:top-6 lg:block"
            >
              <p className="px-2 pb-1 text-xs font-semibold uppercase tracking-wide text-muted">
                {allLabel}
              </p>
              <ul className="flex flex-col gap-0.5 text-sm">
                {!kind && (
                  <li>
                    <a
                      href="#house-h"
                      className="flex min-h-8 items-center rounded-md px-2 text-muted hover:bg-surface-2 hover:text-text"
                    >
                      House rules
                    </a>
                  </li>
                )}
                {shelves.map((s) => (
                  <li key={s.kind}>
                    <a
                      href={`#${shelfAnchor(s.kind)}`}
                      className="flex min-h-8 items-center justify-between gap-2 rounded-md px-2 text-muted hover:bg-surface-2 hover:text-text"
                    >
                      <span>{s.label}</span>
                      <span className="text-xs tabular-nums">{s.count}</span>
                    </a>
                  </li>
                ))}
                {kind && (
                  <li className="mt-2 border-t border-border pt-2">
                    <Link
                      href={base}
                      className="flex min-h-8 items-center rounded-md px-2 font-medium text-accent hover:bg-surface-2"
                    >
                      All shelves
                    </Link>
                  </li>
                )}
              </ul>
            </nav>
            <div className="flex min-w-0 flex-col gap-6">
              {search}
              <div className="sticky top-14 z-[5] -mx-4 bg-bg px-4 py-2 sm:top-0 lg:hidden">
                <ShelfJump
                  placeholder={allLabel}
                  shelves={shelves.map((s) => ({
                    anchor: shelfAnchor(s.kind),
                    label: s.label,
                    count: s.count,
                    groups: s.groups.map((g) => ({
                      anchor: shelfAnchor(s.kind, g.label),
                      label: g.label,
                      count: g.items.length,
                    })),
                  }))}
                />
              </div>
              {!kind && (
                <section
                  aria-labelledby="house-h"
                  className="flex scroll-mt-36 lg:scroll-mt-6 flex-col gap-2 rounded-xl border border-border bg-surface p-4"
                >
                  <h2 id="house-h" className="scroll-mt-36 lg:scroll-mt-6 font-semibold">
                    House rules
                  </h2>
                  {house.length === 0 ? (
                    <p className="text-sm text-muted">
                      Your DM hasn&apos;t shared any house rules yet.
                    </p>
                  ) : (
                    <ul className="flex flex-col gap-1.5">
                      {house.map((r) => (
                        <li key={r.id}>
                          <Link
                            href={wikiHref(campaignId, r.id)}
                            className="font-medium hover:underline"
                          >
                            {r.name}
                          </Link>
                          {(r.summary || bodyText(r.body)) && (
                            <span className="text-sm text-muted">
                              {" "}
                              · {r.summary || bodyText(r.body).slice(0, 160)}
                            </span>
                          )}
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              )}
              {shelves.length === 0 && (
                <p className="text-sm text-muted">Nothing on this shelf yet.</p>
              )}
              {shelves.map((s) => (
                <Shelf key={s.kind} shelf={s} entryBase={base} />
              ))}
              <p className="text-sm text-muted">
                {pack.id === "dnd5e"
                  ? "The free 5e rules (SRD 5.2). Your DM\u2019s own books stay private."
                  : `Your campaign plays ${pack.name}; these are the free 5e rules (SRD 5.2) for reference. Your DM\u2019s own books stay private.`}
              </p>
            </div>
          </div>
        )}
      </div>
    </PlayerShell>
  );
}

/** One shelf: a title, a line of links to its groups, then each group's names in columns. */
function Shelf({ shelf, entryBase }: { shelf: BrowseShelf; entryBase: string }) {
  const many = shelf.groups.length > 1;
  return (
    <section
      id={shelfAnchor(shelf.kind)}
      aria-labelledby={`${shelfAnchor(shelf.kind)}-h`}
      className="flex scroll-mt-36 lg:scroll-mt-6 flex-col gap-3 rounded-xl border border-border bg-surface p-4"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 id={`${shelfAnchor(shelf.kind)}-h`} className="text-lg font-semibold">
          {shelf.label}{" "}
          <span className="text-sm font-normal text-muted tabular-nums">
            {shelf.count}
          </span>
        </h2>
        {many && (
          <nav
            aria-label={`${shelf.label} groups`}
            className="hidden flex-wrap gap-x-3 gap-y-1 text-sm lg:flex"
          >
            {shelf.groups.map((g) => (
              <a
                key={g.label}
                href={`#${shelfAnchor(shelf.kind, g.label)}`}
                className="text-muted hover:text-text hover:underline"
              >
                {g.label}
              </a>
            ))}
          </nav>
        )}
      </div>
      {shelf.groups.map((g) => (
        <div
          key={g.label}
          id={many ? shelfAnchor(shelf.kind, g.label) : undefined}
          className="flex scroll-mt-36 lg:scroll-mt-6 flex-col gap-1.5"
        >
          {many && (
            <h3 className="text-xs font-semibold uppercase tracking-wide text-muted">
              {g.label}{" "}
              <span className="font-normal tabular-nums">{g.items.length}</span>
            </h3>
          )}
          <ul
            aria-label={many ? `${shelf.label}: ${g.label}` : shelf.label}
            className="columns-2 gap-x-6 sm:columns-3 xl:columns-4"
          >
            {g.items.map((it) => (
              <li key={it.id} className="break-inside-avoid">
                <Link
                  href={`${entryBase}/${it.id}`}
                  className="flex min-h-9 items-baseline gap-1.5 rounded px-1 py-1 text-sm hover:bg-surface-2 sm:min-h-0 sm:py-0.5"
                >
                  <span className="min-w-0">{it.name}</span>
                  {it.meta && (
                    <span className="shrink-0 text-xs text-muted">{it.meta}</span>
                  )}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </section>
  );
}

function Hits({
  campaignId,
  hits,
  empty,
}: {
  campaignId: string;
  hits: RuleHit[];
  empty: string;
}) {
  if (!hits.length) return <p className="text-sm text-muted">{empty}</p>;
  return (
    <ul
      className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-surface"
      aria-label="Results"
    >
      {hits.map((h) => (
        <li key={h.id}>
          <Link
            href={playHref(campaignId, `/rules/${h.id}`)}
            className="flex flex-col px-3 py-2 hover:bg-surface-2"
          >
            <span className="font-medium">{h.name}</span>
            <span className="text-xs text-muted">
              {KIND_LABEL[h.kind as CompendiumKind] ?? h.kind}
              {h.summary && ` · ${h.summary}`}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
