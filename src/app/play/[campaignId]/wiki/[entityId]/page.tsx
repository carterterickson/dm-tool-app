import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { loadPlay } from "@/features/players/load";
import { PlayerShell } from "@/features/players/player-shell";
import { WikiEntity } from "@/features/players/player-views";
import { pageTitle } from "@/lib/site";
import { PageSkeleton } from "@/components/ui/page-skeleton";

export const metadata: Metadata = { title: pageTitle("Wiki") };

type Props = PageProps<"/play/[campaignId]/wiki/[entityId]">;

export default function Page(props: Props) {
  return (
    <Suspense fallback={<PageSkeleton label="Loading…" />}>
      <Entry {...props} />
    </Suspense>
  );
}

async function Entry({ params }: Props) {
  const { campaignId, entityId } = await params;
  const { campaign, rows } = await loadPlay(campaignId);
  const row = rows.find((r) => r.id === entityId);
  if (!row) notFound();
  return (
    <PlayerShell campaign={campaign} tab="wiki">
      <WikiEntity campaignId={campaignId} row={row} rows={rows} />
    </PlayerShell>
  );
}
