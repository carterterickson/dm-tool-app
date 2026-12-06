import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { entityIndex } from "@/features/lore/data";
import { makeResolver } from "@/features/lore/resolver";
import { playedSessions } from "@/features/memory/data";
import { Chronicle } from "@/features/memory/views";
import { getWorld } from "@/features/worlds/data";
import { pageTitle } from "@/lib/site";
import { PageSkeleton } from "@/components/ui/page-skeleton";

export const metadata: Metadata = { title: pageTitle("Story so far") };

type Props = PageProps<"/w/[worldId]/c/[campaignId]/chronicle">;

export default function ChroniclePage(props: Props) {
  return (
    <Suspense fallback={<PageSkeleton label="Loading…" />}>
      <ChronicleBody {...props} />
    </Suspense>
  );
}

async function ChronicleBody({ params }: Props) {
  const { worldId, campaignId } = await params;
  const [world, sessions, index] = await Promise.all([getWorld(worldId), playedSessions(campaignId), entityIndex(worldId)]);
  const campaign = world?.campaigns.find((c) => c.id === campaignId);
  if (!world || !campaign) notFound();
  const base = `/w/${worldId}/c/${campaignId}`;
  return (
    <>
      <main className="mx-auto flex w-full max-w-2xl flex-col gap-6 px-4 py-6">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">{campaign.name}: the story so far</h1>
        </div>
        <Chronicle sessions={sessions} resolve={makeResolver(worldId, index)} base={base} />
      </main>
    </>
  );
}
