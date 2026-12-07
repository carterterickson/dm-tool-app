import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/ui/page-skeleton";
import { entriesById } from "@/features/compendium/data";
import { KIND_LABEL } from "@/features/compendium/entry";
import { CompendiumEntryView } from "@/features/compendium/entry-cards";
import { loadPlay } from "@/features/players/load";
import { PlayerShell } from "@/features/players/player-shell";
import { publicIds, readRuleKind } from "@/features/players/rules";
import { playHref } from "@/features/players/wiki";
import { pageTitle } from "@/lib/site";

export const metadata: Metadata = { title: pageTitle("Books and rules") };

type Props = PageProps<"/play/[campaignId]/rules/[id]">;

export default function Page(props: Props) {
  return (
    <Suspense fallback={<PageSkeleton label="Loading…" />}>
      <Entry {...props} />
    </Suspense>
  );
}

/** One rule, spell or item for a player. Only kinds on the players' shelves; the database hides the DM's books. */
async function Entry({ params }: Props) {
  const { campaignId, id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const [{ campaign }, found, open] = await Promise.all([
    loadPlay(campaignId),
    entriesById([id]),
    publicIds([id]),
  ]);
  const e = found.get(id);
  if (!e || !readRuleKind(e.kind) || !open.has(id)) notFound();
  return (
    <PlayerShell
      campaign={campaign}
      tab="wiki"
      wide={false}
      back={{ href: playHref(campaignId, "/rules"), label: "Books and rules" }}
    >
      <article
        className="flex flex-col gap-3 rounded-xl border border-border bg-surface p-4"
        aria-labelledby="entry-name"
      >
        <div className="flex flex-col gap-0.5">
          <span className="eyebrow">
            {KIND_LABEL[e.kind]}
            {e.source && ` · ${e.source}`}
          </span>
          <h1
            id="entry-name"
            className={
              e.data ? "sr-only" : "text-2xl font-semibold tracking-tight"
            }
          >
            {e.name}
          </h1>
        </div>
        <CompendiumEntryView e={e} />
      </article>
    </PlayerShell>
  );
}
