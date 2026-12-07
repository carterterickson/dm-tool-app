import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/ui/page-skeleton";
import { FilterSelect } from "@/components/ui/filter-select";
import { input } from "@/components/ui/styles";
import { KIND_LABEL } from "@/features/compendium/entry";
import { loadPlay } from "@/features/players/load";
import { PlayerShell } from "@/features/players/player-shell";
import {
  readRuleKind,
  RULE_SHELVES,
  rulesShelf,
  searchRules,
  type RuleHit,
} from "@/features/players/rules";
import { bodyText, playHref, wikiHref } from "@/features/players/wiki";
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

/** Books and rules for players (pick A): house rules on top, a search, and shelves of the 5e rules. */
async function Rules({ params, searchParams }: Props) {
  const { campaignId } = await params;
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.slice(0, 60) : "";
  const kind = readRuleKind(sp.kind);
  const { campaign, rows } = await loadPlay(campaignId);
  const base = playHref(campaignId, "/rules");
  const house = rows
    .filter((r) => r.type === "house_rule")
    .sort((a, b) => a.name.localeCompare(b.name));
  const hits = q
    ? await searchRules(q, kind)
    : kind
      ? await rulesShelf(kind)
      : [];
  const shelfHref = (k: string) =>
    `${base}?kind=${k}${q ? `&q=${encodeURIComponent(q)}` : ""}`;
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
        <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_16rem] sm:items-end">
          <form action={base} role="search" className="flex flex-col gap-2">
            {kind && <input type="hidden" name="kind" value={kind} />}
            <label htmlFor="rules-q" className="sr-only">
              Search the rules
            </label>
            <input
              id="rules-q"
              name="q"
              type="search"
              defaultValue={q}
              placeholder="Search rules, spells, items, conditions…"
              className={input}
            />
          </form>
          <FilterSelect
            label="Shelf"
            className="sm:w-64"
            value={kind ?? ""}
            groups={[
              {
                options: [
                  {
                    value: "",
                    label: q ? "All the rules" : "House rules",
                    href: q ? `${base}?q=${encodeURIComponent(q)}` : base,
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
        {!q && !kind && (
          <section
            aria-labelledby="house-h"
            className="flex flex-col gap-2 rounded-xl border border-border bg-surface p-4"
          >
            <h2 id="house-h" className="font-semibold">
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
        {(q || kind) && (
          <Hits
            campaignId={campaignId}
            hits={hits}
            empty={
              q
                ? `Nothing in the rules matches “${q}”.`
                : "Nothing on this shelf yet."
            }
          />
        )}
        {!q && !kind && (
          <p className="text-sm text-muted">
            The free 5e rules (SRD 5.2). Your DM&apos;s own books stay private.
          </p>
        )}
      </div>
    </PlayerShell>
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
