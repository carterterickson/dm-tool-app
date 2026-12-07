import type { Metadata } from "next";
import { StoryTabs } from "@/features/story/ui";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { featureReady } from "@/features/ai/client";
import { livingStory } from "@/features/story/data";
import { WorldBoard } from "@/features/story/world-board";
import { getWorld } from "@/features/worlds/data";
import { pageTitle } from "@/lib/site";
import { PageSkeleton } from "@/components/ui/page-skeleton";

export const metadata: Metadata = { title: pageTitle("Factions and clocks") };

type Props = PageProps<"/w/[worldId]/c/[campaignId]/world/trackers">;

export default function Page(props: Props) {
  return (
    <Suspense fallback={<PageSkeleton label="Loading…" />}>
      <Body {...props} />
    </Suspense>
  );
}

async function Body({ params }: Props) {
  const { worldId, campaignId } = await params;
  const world = await getWorld(worldId);
  if (!world?.campaigns.some((c) => c.id === campaignId)) notFound();
  const ctx = { worldId, campaignId };
  const [{ rows }, ai] = await Promise.all([livingStory(worldId, campaignId), featureReady("brainstorm")]);
  return (
    <>
      <main className="mx-auto flex w-full max-w-5xl flex-col gap-6 px-4 py-6">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-semibold tracking-tight">Factions and clocks</h1>
          <p className="text-sm text-muted">Everything that moves while the party is away. The world turn reads all of it.</p>
        </div>
        <StoryTabs ctx={ctx} active="trackers" />
        <WorldBoard ctx={ctx} rows={rows} aiFlavor={ai.ready} view="trackers" />
      </main>
    </>
  );
}
