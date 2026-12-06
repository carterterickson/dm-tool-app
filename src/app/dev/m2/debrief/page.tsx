import type { Metadata } from "next";
import { buildProposals, improvisedIn, readDebrief } from "@/features/memory/debrief";
import { SessionTabs } from "@/features/memory/views";
import { ArcMarker } from "@/features/story/arc-marker";
import { pageTitle } from "@/lib/site";
import { C, rows } from "../../m3/sample";
import { Frame, Head } from "../frame";
import { DebriefPreview } from "../preview";
import { combatants, events, id, index, S, story, W } from "../sample";

export const metadata: Metadata = { title: pageTitle("Debrief preview") };

export default function Page() {
  const proposals = buildProposals({ events, combatants, index, locationId: id(20) });
  return (
    <Frame>
      <Head title="Debrief · Session 5: Smoke over the mill" sub="Check what the log picked up, fix anything wrong, then finish. About 10 minutes." />
      <SessionTabs base="/dev/m2" sessionId={S} current="debrief" />
      <DebriefPreview
        sessionId={S}
        worldId={W}
        initial={readDebrief({ seeds: ["Old Pell comes back with a map of the marsh"] })}
        proposals={proposals}
        improvised={improvisedIn(index, 5)}
        pcs={story.filter((s) => s.type === "pc")}
        events={events}
        index={index}
        startLocationId={id(20)}
        startDate="4th of Frostfall"
      />
      <ArcMarker worldId={W} campaignId={C} rows={rows} sessionNumber={5} />
    </Frame>
  );
}
