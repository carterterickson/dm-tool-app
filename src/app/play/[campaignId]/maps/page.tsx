import type { Metadata } from "next";
import { Suspense } from "react";
import { playerMaps } from "@/features/players/data";
import { loadPlay } from "@/features/players/load";
import { MapsView } from "@/features/players/maps-view";
import { PlayerShell } from "@/features/players/player-shell";
import { pageTitle } from "@/lib/site";

export const metadata: Metadata = { title: pageTitle("Maps") };

type Props = PageProps<"/play/[campaignId]/maps">;

export default function Page(props: Props) {
  return (
    <Suspense fallback={<p className="px-4 py-8 text-muted">Loading…</p>}>
      <Maps {...props} />
    </Suspense>
  );
}

async function Maps({ params, searchParams }: Props) {
  const { campaignId } = await params;
  const { map } = await searchParams;
  const { campaign, rows } = await loadPlay(campaignId);
  const maps = await playerMaps(campaignId).catch(() => []);
  return (
    <PlayerShell campaign={campaign} tab="maps">
      <MapsView campaignId={campaignId} maps={maps} current={typeof map === "string" ? map : null} known={rows.map((r) => r.id)} />
    </PlayerShell>
  );
}
