import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { livingStory } from "@/features/story/data";
import { MysteriesBoard } from "@/features/story/mysteries-board";
import { StoryTabs } from "@/features/story/ui";
import { getWorld } from "@/features/worlds/data";
import { pageTitle } from "@/lib/site";
import { PageSkeleton } from "@/components/ui/page-skeleton";

export const metadata: Metadata = { title: pageTitle("Mysteries") };

type Props = PageProps<"/w/[worldId]/c/[campaignId]/story/mysteries">;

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
  const { rows, currentSession } = await livingStory(worldId, campaignId);
  return (
    <>
      <main className="mx-auto flex w-full max-w-5xl flex-col gap-6 px-4 py-6">
        <h1 className="text-2xl font-semibold tracking-tight">Mysteries</h1>
        <StoryTabs ctx={ctx} active="mysteries" />
        <MysteriesBoard ctx={ctx} rows={rows} current={currentSession} />
      </main>
    </>
  );
}
