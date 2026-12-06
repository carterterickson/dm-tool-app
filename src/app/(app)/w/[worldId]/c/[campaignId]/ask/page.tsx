import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { AskBox } from "@/features/ai/ask-box";
import { featureReady } from "@/features/ai/client";
import { dmCampaign } from "@/features/ai/data";
import { pageTitle } from "@/lib/site";
import { PageSkeleton } from "@/components/ui/page-skeleton";

export const metadata: Metadata = { title: pageTitle("Ask your campaign") };
export const maxDuration = 120;

type Props = PageProps<"/w/[worldId]/c/[campaignId]/ask">;

export default function AskPage(props: Props) {
  return (
    <Suspense fallback={<PageSkeleton label="Loading…" />}>
      <Ask {...props} />
    </Suspense>
  );
}

async function Ask({ params }: Props) {
  const { worldId, campaignId } = await params;
  const [campaign, ready] = await Promise.all([dmCampaign(campaignId), featureReady("ask")]);
  if (!campaign || campaign.worldId !== worldId) notFound();
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-col gap-4 px-4 py-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Ask your campaign</h1>
        <p className="text-sm text-muted">Plain questions, answered from your lore, recaps and session logs, with links to where it came from.</p>
      </div>
      <AskBox campaignId={campaignId} ready={ready.ready} why={ready.why} />
    </main>
  );
}
