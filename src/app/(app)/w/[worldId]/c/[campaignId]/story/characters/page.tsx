import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { CharactersBoard } from "@/features/story/characters-board";
import { livingStory, pcLinks, spotlightEvents } from "@/features/story/data";
import { StoryTabs } from "@/features/story/ui";
import { getWorld } from "@/features/worlds/data";
import { pageTitle } from "@/lib/site";
import { PageSkeleton } from "@/components/ui/page-skeleton";

export const metadata: Metadata = { title: pageTitle("Characters") };

type Props = PageProps<"/w/[worldId]/c/[campaignId]/story/characters">;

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
  const { rows, sessions } = await livingStory(worldId, campaignId);
  const pcIds = rows.filter((r) => r.type === "pc").map((r) => r.id);
  const [events, links] = await Promise.all([spotlightEvents(campaignId, pcIds), pcLinks(pcIds)]);
  return (
    <>
      <main className="mx-auto flex w-full max-w-5xl flex-col gap-6 px-4 py-6">
        <h1 className="text-2xl font-semibold tracking-tight">Character Arcs</h1>
        <StoryTabs ctx={ctx} active="characters" />
        <CharactersBoard ctx={ctx} rows={rows} events={events} sessions={sessions} links={links} />
      </main>
    </>
  );
}
