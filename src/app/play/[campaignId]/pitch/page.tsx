import type { Metadata } from "next";
import { isPitchType } from "@/features/proposals/proposals";
import { Suspense } from "react";
import { loadPlay } from "@/features/players/load";
import { PlayerShell } from "@/features/players/player-shell";
import { commentOnProposal, pitchLore, revisePitch, withdrawPitch } from "@/features/proposals/actions";
import { myPitches } from "@/features/proposals/data";
import { PitchView } from "@/features/proposals/pitch-view";
import { pageTitle } from "@/lib/site";
import { PageSkeleton } from "@/components/ui/page-skeleton";

export const metadata: Metadata = { title: pageTitle("Pitch lore") };

type Props = PageProps<"/play/[campaignId]/pitch">;

export default function Page(props: Props) {
  return (
    <Suspense fallback={<PageSkeleton label="Loading…" />}>
      <Pitch {...props} />
    </Suspense>
  );
}

async function Pitch({ params, searchParams }: Props) {
  const { campaignId } = await params;
  const { to, type } = await searchParams;
  const { campaign, rows } = await loadPlay(campaignId);
  const pitches = await myPitches(campaignId).catch(() => []);
  // Players can add to any page they know more than the name of; the server checks the target is in their wiki.
  const pages = rows.filter((r) => r.tier === "full" || r.tier === "partial").map((r) => ({ id: r.id, name: r.name, type: r.type }));
  const target = typeof to === "string" && pages.some((p) => p.id === to) ? to : "";
  return (
    <PlayerShell campaign={campaign} tab="pitch">
      <PitchView
        campaignId={campaignId}
        me={campaign.userId}
        pages={pages}
        pitches={pitches}
        target={target}
        initialType={typeof type === "string" && isPitchType(type) ? type : undefined}
        actions={{ pitch: pitchLore, revise: revisePitch, withdraw: withdrawPitch, comment: commentOnProposal }}
      />
    </PlayerShell>
  );
}
