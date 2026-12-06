import type { Metadata } from "next";
import { Suspense } from "react";
import { tableLive } from "@/features/players/data";
import { LivePhone } from "@/features/players/live-phone";
import { loadPlay } from "@/features/players/load";
import { PlayerShell } from "@/features/players/player-shell";
import { pageTitle } from "@/lib/site";
import { PageSkeleton } from "@/components/ui/page-skeleton";

export const metadata: Metadata = { title: pageTitle("Live") };

type Props = PageProps<"/play/[campaignId]/live">;

export default function Page(props: Props) {
  return (
    <Suspense fallback={<PageSkeleton label="Loading…" />}>
      <Live {...props} />
    </Suspense>
  );
}

async function Live({ params }: Props) {
  const { campaignId } = await params;
  const { campaign } = await loadPlay(campaignId);
  const initial = await tableLive(campaignId);
  return (
    <PlayerShell campaign={campaign} tab="live">
      <LivePhone campaignId={campaignId} userId={campaign.userId} initial={initial} />
    </PlayerShell>
  );
}
