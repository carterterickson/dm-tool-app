import type { Metadata } from "next";
import { Suspense } from "react";
import { savePartyNotes } from "@/features/players/actions";
import { partyNotes, roster } from "@/features/players/data";
import { loadPlay } from "@/features/players/load";
import { PlayerShell } from "@/features/players/player-shell";
import { PartyView } from "@/features/players/player-views";
import { pageTitle } from "@/lib/site";
import { PageSkeleton } from "@/components/ui/page-skeleton";

export const metadata: Metadata = { title: pageTitle("Party") };

type Props = PageProps<"/play/[campaignId]/party">;

export default function Page(props: Props) {
  return (
    <Suspense fallback={<PageSkeleton label="Loading…" />}>
      <Party {...props} />
    </Suspense>
  );
}

async function Party({ params }: Props) {
  const { campaignId } = await params;
  const { campaign } = await loadPlay(campaignId);
  const [people, notes] = await Promise.all([roster(campaignId), partyNotes(campaignId)]);
  return (
    <PlayerShell campaign={campaign} tab="party">
      <PartyView campaignId={campaignId} roster={people} notes={notes} save={savePartyNotes} />
    </PlayerShell>
  );
}
