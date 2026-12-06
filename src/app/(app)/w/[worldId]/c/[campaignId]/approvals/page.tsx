import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { approveMany, decideProposal } from "@/features/proposals/actions";
import { ApprovalInbox } from "@/features/proposals/approval-inbox";
import { dmProposals } from "@/features/proposals/data";
import { getWorld } from "@/features/worlds/data";
import { pageTitle } from "@/lib/site";
import { PageSkeleton } from "@/components/ui/page-skeleton";
import { LocalDevNotice } from "@/components/ui/local-dev-notice";

export const metadata: Metadata = { title: pageTitle("Approvals") };

type Props = PageProps<"/w/[worldId]/c/[campaignId]/approvals">;

export default function Page(props: Props) {
  return (
    <Suspense fallback={<PageSkeleton label="Loading…" />}>
      <Approvals {...props} />
    </Suspense>
  );
}

async function Approvals({ params }: Props) {
  const { worldId, campaignId } = await params;
  const world = await getWorld(worldId);
  const campaign = world?.campaigns.find((c) => c.id === campaignId);
  if (!world || !campaign) notFound();
  const proposals = await dmProposals(campaignId);
  return (
    <>
      <main className="mx-auto flex w-full max-w-3xl flex-col gap-4 px-4 py-6">
        <LocalDevNotice what="Player pitches" />
        <div className="flex flex-col gap-1">
          <Link href={`/w/${worldId}/c/${campaignId}`} className="eyebrow self-start hover:text-text">
            {campaign.name}
          </Link>
          <h1 className="text-2xl font-semibold tracking-tight">Approvals</h1>
          <p className="text-sm text-muted">Lore that players pitched or that came from your notes. Nothing becomes true until you approve it.</p>
        </div>
        <ApprovalInbox worldId={worldId} campaignId={campaignId} proposals={proposals} actions={{ decide: decideProposal, approveMany }} />
      </main>
    </>
  );
}
