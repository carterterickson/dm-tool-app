import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { campaignStory, listSessions } from "@/features/sessions/data";
import { carryForwardSecrets, threadStatus } from "@/features/sessions/prep";
import { StoryBoard } from "@/features/sessions/story-board";
import { ClueWarnings } from "@/features/story/clue-warnings";
import { StoryTabs } from "@/features/story/ui";
import { getWorld } from "@/features/worlds/data";
import { pageTitle } from "@/lib/site";
import { PageSkeleton } from "@/components/ui/page-skeleton";

export const metadata: Metadata = { title: pageTitle("Story") };

type Props = PageProps<"/w/[worldId]/c/[campaignId]/story">;

export default function StoryPage(props: Props) {
  return (
    <Suspense fallback={<PageSkeleton label="Loading…" />}>
      <Story {...props} />
    </Suspense>
  );
}

async function Story({ params }: Props) {
  const { worldId, campaignId } = await params;
  const world = await getWorld(worldId);
  if (!world?.campaigns.some((c) => c.id === campaignId)) notFound();
  const [story, sessions] = await Promise.all([campaignStory(campaignId), listSessions(campaignId)]);
  const current = sessions.find((s) => s.status !== "played")?.number ?? (sessions[0]?.number ?? 0) + 1;
  const revealed = story.filter((s) => s.type === "secret" && s.status === "revealed");
  return (
    <>
      <main className="mx-auto flex w-full max-w-5xl flex-col gap-6 px-4 py-6">
        <h1 className="text-2xl font-semibold tracking-tight">Threads and secrets</h1>
        <StoryTabs ctx={{ worldId, campaignId }} active="story" />
        <ClueWarnings ctx={{ worldId, campaignId }} rows={story} />
        <StoryBoard
          worldId={worldId}
          campaignId={campaignId}
          threads={threadStatus(story, current)}
          secrets={[...carryForwardSecrets(story, 1000), ...carryForwardSecrets([...revealed.map((r) => ({ ...r, status: "hidden" })), ...story.filter((r) => r.type === "clue")], 1000).map((r) => ({ ...r, status: "revealed" }))]}
          clues={story.filter((r) => r.type === "clue")}
        />
      </main>
    </>
  );
}
