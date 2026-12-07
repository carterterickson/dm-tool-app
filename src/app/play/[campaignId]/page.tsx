import type { Metadata } from "next";
import { Suspense } from "react";
import { markNudgesSeen, saveJournal } from "@/features/players/actions";
import { journals, mySheets, myNudges, playerMaps, sharedRecaps } from "@/features/players/data";
import { lastPlayed, loadPlay } from "@/features/players/load";
import { DmPickPlayer } from "@/features/players/dm-pick";
import { PlayerShell } from "@/features/players/player-shell";
import { PlayerHome } from "@/features/players/player-views";
import { PortalHome } from "@/features/players/portal-home";
import { pageTitle } from "@/lib/site";
import { PageSkeleton } from "@/components/ui/page-skeleton";

export const metadata: Metadata = { title: pageTitle("Player home") };

type Props = PageProps<"/play/[campaignId]">;

export default function Page(props: Props) {
  return (
    <Suspense fallback={<PageSkeleton label="Loading…" />}>
      <Home {...props} />
    </Suspense>
  );
}

async function Home({ params }: Props) {
  const { campaignId } = await params;
  const { campaign, rows } = await loadPlay(campaignId);
  const [{ last, since }, nudges, recaps, sheets, notes, maps] = await Promise.all([
    lastPlayed(campaignId),
    myNudges(campaignId),
    sharedRecaps(campaignId).catch(() => []),
    mySheets(campaignId).catch(() => []),
    journals(campaignId).catch(() => []),
    playerMaps(campaignId).catch(() => []),
  ]);
  // The first shared map with a picture fills the character box until the player adds their own.
  const map = maps.find((m) => m.url);
  const home = (only: "nudges" | "rest") => (
    <PlayerHome campaignId={campaignId} rows={rows} since={since} nudges={nudges} lastSession={last} markSeen={markNudgesSeen} only={only} />
  );
  return (
    <PlayerShell campaign={campaign} tab="home" wide>
      <PortalHome
        campaignId={campaignId}
        me={campaign.userId}
        sheet={sheets[0] ?? null}
        rows={rows}
        recaps={recaps}
        notes={notes}
        currentPlaceId={campaign.currentPlaceId}
        saveNote={saveJournal}
        nudges={home("nudges")}
        sections={home("rest")}
        cover={map?.url ? { src: map.url, name: map.name } : null}
        dmPick={campaign.isDm && !campaign.preview ? <DmPickPlayer campaignId={campaignId} what="character" /> : undefined}
      />
    </PlayerShell>
  );
}
