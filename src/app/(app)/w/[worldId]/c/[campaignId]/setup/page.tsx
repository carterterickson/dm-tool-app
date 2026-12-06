import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { LiveSetupWizard } from "@/features/setup/live";
import { getWorld } from "@/features/worlds/data";
import { pageTitle } from "@/lib/site";

export const metadata: Metadata = { title: pageTitle("Set up campaign") };

type Props = PageProps<"/w/[worldId]/c/[campaignId]/setup">;

export default function SetupPage(props: Props) {
  return (
    <Suspense fallback={<p className="px-4 py-8 text-muted">Loading…</p>}>
      <SetupBody {...props} />
    </Suspense>
  );
}

async function SetupBody({ params }: Props) {
  const { worldId, campaignId } = await params;
  const world = await getWorld(worldId);
  const campaign = world?.campaigns.find((c) => c.id === campaignId);
  if (!world || !campaign) notFound();
  return (
    <>
      <main className="mx-auto flex w-full max-w-4xl flex-col gap-4 px-4 py-6">
        <LiveSetupWizard worldId={worldId} campaignId={campaignId} campaignName={campaign.name} initialPitch={campaign.summary} />
      </main>
    </>
  );
}
