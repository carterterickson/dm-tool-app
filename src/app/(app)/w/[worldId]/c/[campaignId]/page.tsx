import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { worldCover } from "@/features/assets/data";
import { pendingCount } from "@/features/proposals/data";
import { campaignStory, getSession, listSessions, sessionEvents } from "@/features/sessions/data";
import { CampaignHome } from "@/features/sessions/campaign-home";
import { carryForwardSecrets, readPrep, seedPrep, stepScore, threadStatus } from "@/features/sessions/prep";
import { arcsInPlay, rankPcs, worldToMove } from "@/features/home/plan";
import { livingStory, spotlightEvents } from "@/features/story/data";
import { spotlight } from "@/features/story/living";
import { getWorld } from "@/features/worlds/data";
import { pageTitle } from "@/lib/site";
import { PageSkeleton } from "@/components/ui/page-skeleton";

export const metadata: Metadata = { title: pageTitle("Campaign") };

type Props = PageProps<"/w/[worldId]/c/[campaignId]">;

export default function CampaignPage({ params }: Props) {
  return (
    <Suspense fallback={<PageSkeleton label="Loading campaign…" />}>
      <Campaign params={params} />
    </Suspense>
  );
}

async function Campaign({ params }: Pick<Props, "params">) {
  const { worldId, campaignId } = await params;
  const world = await getWorld(worldId);
  const campaign = world?.campaigns.find((c) => c.id === campaignId);
  if (!world || !campaign) notFound();
  const [sessions, waiting, story, living, cover] = await Promise.all([
    listSessions(campaignId),
    pendingCount(campaignId).catch(() => 0),
    campaignStory(campaignId).catch(() => []),
    livingStory(worldId, campaignId).catch(() => null),
    worldCover(worldId).catch(() => null),
  ]);
  const next = [...sessions].reverse().find((s) => s.status !== "played");
  // Seeded exactly like the session's prep page (last session's notes included),
  // so Home shows the same "steps ready" count and next step as that page.
  const last = next ? sessions.find((s) => s.number < next.number) : sessions[0];
  const pcRows = story.filter((r) => r.type === "pc" && r.status !== "retired" && r.status !== "dead");
  const [nextSession, lastSession, lastEvents, events] = await Promise.all([
    next ? getSession(next.id) : null,
    last ? getSession(last.id) : null,
    next && last ? sessionEvents(last.id) : [],
    spotlightEvents(campaignId, pcRows.map((p) => p.id)).catch(() => []),
  ]);
  const lastNotes = lastEvents.filter((e) => ["note", "moment"].includes(e.kind));
  const nextPrep = next ? seedPrep(readPrep(nextSession?.prep), carryForwardSecrets(story), pcRows, lastNotes) : null;
  const visible = nextPrep?.sections.filter((s) => !s.hidden) ?? [];
  const ready = (s: (typeof visible)[number]) => s.items.length > 0 && s.items.every((i) => i.done);
  const firstOpen = visible.findIndex((s) => !ready(s));
  const score = nextPrep ? stepScore(nextPrep) : null;
  const rows = living?.rows ?? story;
  return (
    <CampaignHome
      worldId={world.id}
      worldName={world.name}
      campaign={{ id: campaign.id, name: campaign.name, summary: campaign.summary }}
      sessions={sessions}
      prep={score ? { ...score, step: firstOpen >= 0 ? { number: firstOpen + 1, title: visible[firstOpen].title } : null } : null}
      threads={threadStatus(story, next?.number ?? (sessions[0]?.number ?? 0) + 1)}
      arcs={arcsInPlay(rows)}
      pcs={rankPcs(pcRows, spotlight(pcRows, events, living?.sessions ?? []), readPrep(lastSession?.prep).attendance)}
      world={worldToMove(rows)}
      worldTurnReady={visible.some((s) => s.key === "world_turn" && ready(s))}
      waiting={waiting}
      cover={cover}
    />
  );
}
