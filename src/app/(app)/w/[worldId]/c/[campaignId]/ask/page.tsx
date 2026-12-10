import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AskBox } from "@/features/ai/ask-box";
import { featureReady } from "@/features/ai/client";
import { dmCampaign } from "@/features/ai/data";
import { pageTitle } from "@/lib/site";

export const metadata: Metadata = { title: pageTitle("Ask your campaign") };
export const maxDuration = 120;

type Props = PageProps<"/w/[worldId]/c/[campaignId]/ask">;

export default function AskPage(props: Props) {
  return (
    <Ask {...props} />
  );
}

async function Ask({ params }: Props) {
  const { worldId, campaignId } = await params;
  const [campaign, ready] = await Promise.all([dmCampaign(campaignId), featureReady("ask")]);
  if (!campaign || campaign.worldId !== worldId) notFound();
  return (
    <main className="flex w-full max-w-3xl flex-col gap-4 px-4 sm:px-8 py-6">
      <AskBox campaignId={campaignId} ready={ready.ready} why={ready.why} />
    </main>
  );
}
