import type { Metadata } from "next";
import { Suspense } from "react";
import { loadPlay } from "@/features/players/load";
import { PlayerShell } from "@/features/players/player-shell";
import { MoreView } from "@/features/players/table-views";
import { pageTitle } from "@/lib/site";
import { PageSkeleton } from "@/components/ui/page-skeleton";

export const metadata: Metadata = { title: pageTitle("More") };

type Props = PageProps<"/play/[campaignId]/more">;

export default function Page(props: Props) {
  return (
    <Suspense fallback={<PageSkeleton label="Loading…" />}>
      <More {...props} />
    </Suspense>
  );
}

async function More({ params }: Props) {
  const { campaignId } = await params;
  const { campaign } = await loadPlay(campaignId);
  return (
    <PlayerShell campaign={campaign} tab="more" wide={false}>
      <MoreView campaignId={campaignId} />
    </PlayerShell>
  );
}
