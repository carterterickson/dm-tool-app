import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { entityIndex } from "@/features/lore/data";
import { makeResolver } from "@/features/lore/resolver";
import { eventsFor, playedSessions, sessionAppearances } from "@/features/memory/data";
import { buildDigest } from "@/features/memory/digest";
import { Digest } from "@/features/memory/views";
import { campaignStory } from "@/features/sessions/data";
import { threadStatus } from "@/features/sessions/prep";
import { getWorld } from "@/features/worlds/data";
import { pageTitle } from "@/lib/site";
import { PageSkeleton } from "@/components/ui/page-skeleton";

export const metadata: Metadata = { title: pageTitle("Catch-up") };

type Props = PageProps<"/w/[worldId]/c/[campaignId]/digest">;

export default function DigestPage(props: Props) {
  return (
    <Suspense fallback={<PageSkeleton label="Loading…" />}>
      <DigestBody {...props} />
    </Suspense>
  );
}

const RANGES = [1, 3, 5, 10];

async function DigestBody({ params, searchParams }: Props) {
  const [{ worldId, campaignId }, sp] = await Promise.all([params, searchParams]);
  const n = RANGES.includes(Number(sp.n)) ? Number(sp.n) : 3;
  const [world, all, index, story] = await Promise.all([getWorld(worldId), playedSessions(campaignId), entityIndex(worldId), campaignStory(campaignId)]);
  const campaign = world?.campaigns.find((c) => c.id === campaignId);
  if (!world || !campaign) notFound();
  const played = all.filter((s) => s.status === "played" || s.status === "live").slice(0, n);
  const ids = played.map((s) => s.id);
  const [events, appearances] = await Promise.all([eventsFor(ids), sessionAppearances(ids)]);
  const digest = buildDigest({ sessions: played, events, appearances, entities: index, range: n });
  const base = `/w/${worldId}/c/${campaignId}`;
  const next = all.find((s) => s.status !== "played")?.number ?? (all[0]?.number ?? 0) + 1;
  return (
    <>
      <main className="mx-auto flex w-full max-w-4xl flex-col gap-4 px-4 py-6">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">{campaign.name}: catch-up</h1>
          </div>
          <nav aria-label="Range" className="flex gap-1 text-sm print:hidden">
            {RANGES.map((r) => (
              <Link key={r} href={`?n=${r}`} aria-current={r === n ? "page" : undefined} className={`rounded-md px-2 py-1 ${r === n ? "bg-accent-soft font-medium" : "text-muted hover:bg-surface-2"}`}>
                {r === 1 ? "Last session" : `Last ${r}`}
              </Link>
            ))}
          </nav>
        </div>
        <Digest digest={digest} threads={threadStatus(story, next)} resolve={makeResolver(worldId, index)} worldId={worldId} base={base} />
      </main>
    </>
  );
}
