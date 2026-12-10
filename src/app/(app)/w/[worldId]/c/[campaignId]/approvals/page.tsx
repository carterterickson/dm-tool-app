import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { approveMany, decideProposal } from "@/features/proposals/actions";
import { ApprovalInbox } from "@/features/proposals/approval-inbox";
import { dmProposals } from "@/features/proposals/data";
import { getWorld } from "@/features/worlds/data";
import { pageTitle } from "@/lib/site";
import { LocalDevNotice } from "@/components/ui/local-dev-notice";

export const metadata: Metadata = { title: pageTitle("Approvals") };

type Props = PageProps<"/w/[worldId]/c/[campaignId]/approvals">;

export default function Page(props: Props) {
  return (
    <Approvals {...props} />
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
      <main className="flex w-full max-w-3xl flex-col gap-4 px-4 sm:px-8 py-6">
        <LocalDevNotice what="Player pitches" />
        <ApprovalInbox worldId={worldId} campaignId={campaignId} proposals={proposals} actions={{ decide: decideProposal, approveMany }} />
      </main>
    </>
  );
}
