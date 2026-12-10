import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { worldCover } from "@/features/assets/data";
import { pendingCount } from "@/features/proposals/data";
import { campaignStory, getSession, listSessions, sessionEvents } from "@/features/sessions/data";
import { CampaignHome } from "@/features/sessions/campaign-home";
import { startProgress } from "@/features/start/progress";
import { carryForwardSecrets, readPrep, sectionReady, seedPrep, shownSections, stepScore, threadStatus } from "@/features/sessions/prep";
import { prepBlocks } from "@/features/blocks/data";
import { arcsInPlay, rankPcs, worldToMove } from "@/features/home/plan";
import { livingStory, spotlightEvents } from "@/features/story/data";
import { spotlight } from "@/features/story/living";
import { getWorld } from "@/features/worlds/data";
import { pageTitle } from "@/lib/site";
import { renownTracks } from "@/features/renown/data";
import { readAutoRenown } from "@/features/renown/renown";
import { RenownAuto } from "@/features/renown/renown-auto";

export const metadata: Metadata = { title: pageTitle("Campaign") };

type Props = PageProps<"/w/[worldId]/c/[campaignId]">;

export default function CampaignPage({ params }: Props) {
  return (
    <Campaign params={params} />
  );
}

async function Campaign({ params }: Pick<Props, "params">) {
  const { worldId, campaignId } = await params;
  // Everything that needs only the URL loads at once; the rest waits only for what it uses.
  const [world, sessions, waiting, story, living, cover, blocks, tracks] = await Promise.all([
    getWorld(worldId),
    listSessions(campaignId),
    pendingCount(campaignId).catch(() => 0),
    campaignStory(campaignId).catch(() => []),
    livingStory(worldId, campaignId).catch(() => null),
    worldCover(worldId).catch(() => null),
    prepBlocks(worldId).catch(() => []),
    renownTracks(campaignId).catch(() => []),
  ]);
  const campaign = world?.campaigns.find((c) => c.id === campaignId);
  if (!world || !campaign) notFound();
  const next = [...sessions].reverse().find((s) => s.status !== "played");
  // Seeded exactly like the session's prep page (last session's notes included),
  // so Home shows the same "steps ready" count and next step as that page.
  const last = next ? sessions.find((s) => s.number < next.number) : sessions[0];
  const pcRows = story.filter((r) => r.type === "pc" && r.status !== "retired" && r.status !== "dead");
  const played = sessions.find((s) => s.status === "played");
  const [nextSession, lastSession, lastEvents, events, playedSession, start] = await Promise.all([
    next ? getSession(next.id) : null,
    last ? getSession(last.id) : null,
    next && last ? sessionEvents(last.id) : [],
    spotlightEvents(campaignId, pcRows.map((p) => p.id)).catch(() => []),
    played && played.id !== last?.id ? getSession(played.id) : null,
    // Before any session, Next up follows the campaign's start path (first-time review, choice 1 A).
    sessions.length === 0 ? startProgress(campaign, world.name, sessions).catch(() => null) : null,
  ]);
  const auto = readAutoRenown(((((playedSession ?? (played && played.id === last?.id ? lastSession : null))?.prep) ?? {}) as Record<string, unknown>).renown_auto);
  const lastNotes = lastEvents.filter((e) => ["note", "moment"].includes(e.kind));
  const nextPrep = next ? seedPrep(readPrep(nextSession?.prep), carryForwardSecrets(story), pcRows, lastNotes) : null;
  const visible = shownSections(nextPrep?.sections ?? []).filter((s) => !s.hidden);
  const fields = Object.fromEntries(blocks.map((b) => [b.id, b.fields]));
  const ready = (s: (typeof visible)[number]) => !!nextPrep && sectionReady(s, nextPrep, fields);
  const firstOpen = visible.findIndex((s) => !ready(s));
  const score = nextPrep ? stepScore(nextPrep, fields) : null;
  const rows = living?.rows ?? story;
  return (
    <CampaignHome
      worldId={world.id}
      worldName={world.name}
      campaign={{ id: campaign.id, name: campaign.name, summary: campaign.summary }}
      sessions={sessions}
      start={start}
      prep={score ? { ...score, step: firstOpen >= 0 ? { number: firstOpen + 1, title: visible[firstOpen].title } : null } : null}
      threads={threadStatus(story, next?.number ?? (sessions[0]?.number ?? 0) + 1)}
      arcs={arcsInPlay(rows)}
      pcs={rankPcs(pcRows, spotlight(pcRows, events, living?.sessions ?? []), readPrep(lastSession?.prep).attendance)}
      world={worldToMove(rows)}
      worldTurnReady={visible.some((s) => s.key === "world_turn" && ready(s))}
      waiting={waiting}
      cover={cover}
      renown={
        played && auto && auto.changes.length > 0 ? (
          <RenownAuto sessionId={played.id} initial={auto} scores={Object.fromEntries(tracks.map((t) => [t.id, Number(t.fields.score) || 0]))} worldHref={`/w/${world.id}/c/${campaignId}/world#renown`} />
        ) : undefined
      }
    />
  );
}
