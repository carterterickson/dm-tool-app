import type { Metadata } from "next";
import { Suspense } from "react";
import { sharedRecaps } from "@/features/players/data";
import { loadPlay } from "@/features/players/load";
import { PlayerShell } from "@/features/players/player-shell";
import { RecapsView } from "@/features/players/table-views";
import { pageTitle } from "@/lib/site";
import { PageSkeleton } from "@/components/ui/page-skeleton";

export const metadata: Metadata = { title: pageTitle("Recaps") };

type Props = PageProps<"/play/[campaignId]/recaps">;

export default function Page(props: Props) {
  return (
    <Suspense fallback={<PageSkeleton label="Loading…" />}>
      <Recaps {...props} />
    </Suspense>
  );
}

async function Recaps({ params }: Props) {
  const { campaignId } = await params;
  const { campaign, rows } = await loadPlay(campaignId);
  const recaps = await sharedRecaps(campaignId).catch(() => []);
  return (
    <PlayerShell campaign={campaign} tab="recaps">
      <RecapsView campaignId={campaignId} recaps={recaps} rows={rows} />
    </PlayerShell>
  );
}
