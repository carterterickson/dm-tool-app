import type { Metadata } from "next";
import { Suspense } from "react";
import { loadPlay } from "@/features/players/load";
import { PlayerShell } from "@/features/players/player-shell";
import { WikiIndex } from "@/features/players/player-views";
import { pageTitle } from "@/lib/site";
import { PageSkeleton } from "@/components/ui/page-skeleton";

export const metadata: Metadata = { title: pageTitle("Wiki") };

type Props = PageProps<"/play/[campaignId]/wiki">;

export default function Page(props: Props) {
  return (
    <Suspense fallback={<PageSkeleton label="Loading…" />}>
      <Wiki {...props} />
    </Suspense>
  );
}

async function Wiki({ params, searchParams }: Props) {
  const { campaignId } = await params;
  const { type, tag } = await searchParams;
  const { campaign, rows } = await loadPlay(campaignId);
  return (
    <PlayerShell campaign={campaign} tab="wiki">
      <WikiIndex campaignId={campaignId} rows={rows} only={typeof type === "string" ? type : ""} tag={typeof tag === "string" ? tag : ""} />
    </PlayerShell>
  );
}
