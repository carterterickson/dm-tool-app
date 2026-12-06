import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { featureReady } from "@/features/ai/client";
import { TranscriptPanel } from "@/features/ai/transcript-panel";
import { entityIndex } from "@/features/lore/data";
import { LiveRecap } from "@/features/memory/live";
import { SessionTabs } from "@/features/memory/views";
import { campaignStory, getSession } from "@/features/sessions/data";
import { missing, readPrep } from "@/features/sessions/prep";
import { getWorld } from "@/features/worlds/data";
import { pageTitle } from "@/lib/site";
import { PageSkeleton } from "@/components/ui/page-skeleton";

// Reading a long transcript can take a couple of minutes.
export const maxDuration = 300;

export const metadata: Metadata = { title: pageTitle("Recap") };

type Props = PageProps<"/w/[worldId]/c/[campaignId]/s/[sessionId]/recap">;

export default function RecapPage(props: Props) {
  return (
    <Suspense fallback={<PageSkeleton label="Loading recap…" />}>
      <Recap {...props} />
    </Suspense>
  );
}

async function Recap({ params }: Props) {
  const { worldId, campaignId, sessionId } = await params;
  const [session, index, world, story, ai] = await Promise.all([getSession(sessionId), entityIndex(worldId), getWorld(worldId), campaignStory(campaignId), featureReady("recap")]);
  const campaign = world?.campaigns.find((c) => c.id === campaignId);
  if (!session || !campaign || session.campaign_id !== campaignId) notFound();
  const base = `/w/${worldId}/c/${campaignId}`;
  const away = missing(readPrep(session.prep).attendance, story.filter((r) => r.type === "pc"));
  const title = `Session ${session.number}${session.title ? `: ${session.title}` : ""}`;
  return (
    <>
      <main className="mx-auto flex w-full max-w-5xl flex-col gap-4 px-4 py-6">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">Recap · {title}</h1>
          </div>
          <Link href={`${base}/chronicle`} className="text-sm text-muted hover:underline">Whole chronicle</Link>
        </div>
        <SessionTabs base={base} sessionId={session.id} current="recap" />
        {!session.debriefed_at && !session.recap && (
          <p className="rounded-md bg-surface-2 p-3 text-sm">
            Tip: <Link href={`${base}/s/${session.id}/debrief`} className="underline">run the debrief</Link> first and the recap drafts itself.
          </p>
        )}
        {(away.absent.length > 0 || away.late.length > 0) && (
          <p role="note" className="rounded-md border border-border bg-surface p-3 text-sm">
            {away.absent.length > 0 && <>Missed this session: <strong>{away.absent.map((p) => p.name).join(", ")}</strong>. Send them the recap. </>}
            {away.late.length > 0 && <>Arrived late: {away.late.map((p) => p.name).join(", ")}.</>}
          </p>
        )}
        <TranscriptPanel campaignId={campaignId} sessionId={session.id} approvalsHref={`${base}/approvals`} ready={ai.ready} why={ai.why} defaultOpen={!session.recap} />
        <LiveRecap
          key={session.recap ? "recap" : "empty"}
          sessionId={session.id}
          worldId={worldId}
          campaignName={campaign.name}
          title={`${campaign.name} · ${title}`}
          initial={session.recap}
          sharedAt={session.recap_shared_at}
          index={index}
        />
      </main>
    </>
  );
}
