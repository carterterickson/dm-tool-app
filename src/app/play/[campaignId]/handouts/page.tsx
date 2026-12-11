import type { Metadata } from "next";
import { Suspense } from "react";
import { myHandouts, myLetters } from "@/features/players/data";
import { loadPlay } from "@/features/players/load";
import { PlayerShell } from "@/features/players/player-shell";
import { HandoutsView } from "@/features/players/table-views";
import { pageTitle } from "@/lib/site";
import { PageSkeleton } from "@/components/ui/page-skeleton";

export const metadata: Metadata = { title: pageTitle("Handouts") };

type Props = PageProps<"/play/[campaignId]/handouts">;

export default function Page(props: Props) {
  return (
    <Suspense fallback={<PageSkeleton label="Loading…" />}>
      <Handouts {...props} />
    </Suspense>
  );
}

async function Handouts({ params }: Props) {
  const { campaignId } = await params;
  const { campaign } = await loadPlay(campaignId);
  const [handouts, letters] = await Promise.all([myHandouts(campaignId).catch(() => []), myLetters(campaignId).catch(() => [])]);
  return (
    <PlayerShell campaign={campaign} tab="handouts">
      <HandoutsView handouts={handouts} letters={letters} />
    </PlayerShell>
  );
}
