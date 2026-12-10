import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { debriefData } from "@/features/memory/data";
import { LiveDebrief } from "@/features/memory/live";
import { SessionTabs } from "@/features/memory/views";
import { ArcMarker } from "@/features/story/arc-marker";
import { livingStory } from "@/features/story/data";
import { pageTitle } from "@/lib/site";
import { ownTitle } from "@/features/sessions/title";

export const metadata: Metadata = { title: pageTitle("Debrief") };

type Props = PageProps<"/w/[worldId]/c/[campaignId]/s/[sessionId]/debrief">;

export default function DebriefPage(props: Props) {
  return (
    <Debrief {...props} />
  );
}

async function Debrief({ params }: Props) {
  const { worldId, campaignId, sessionId } = await params;
  const [data, living] = await Promise.all([debriefData(worldId, sessionId), livingStory(worldId, campaignId)]);
  if (!data || data.session.campaign_id !== campaignId) notFound();
  const { session } = data;
  const base = `/w/${worldId}/c/${campaignId}`;
  return (
    <>
      <main className="flex w-full max-w-5xl flex-col gap-4 px-4 sm:px-8 py-6">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Debrief · Session {session.number}{ownTitle(session.number, session.title) && `: ${ownTitle(session.number, session.title)}`}</h1>
          <p className="text-sm text-muted">
            {session.debriefed_at ? `Finished ${new Date(session.debriefed_at).toLocaleDateString()}. You can change it and finish again.` : "Check what the log picked up, fix anything wrong, then finish. About 10 minutes."}
          </p>
        </div>
        <SessionTabs base={base} sessionId={session.id} current="debrief" />
        <LiveDebrief
          sessionId={session.id}
          worldId={worldId}
          initial={data.debrief}
          proposals={data.proposals}
          improvised={data.improvised}
          pcs={data.pcs}
          events={data.events}
          index={data.index}
          startLocationId={session.location_id}
          startDate={session.in_world_date}
        />
        <ArcMarker worldId={worldId} campaignId={campaignId} rows={living.rows} sessionNumber={session.number} />
      </main>
    </>
  );
}
