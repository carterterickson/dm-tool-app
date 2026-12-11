import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { campaignStory, listSessions } from "@/features/sessions/data";
import { carryForwardSecrets, threadStatus } from "@/features/sessions/prep";
import { StoryBoard } from "@/features/sessions/story-board";
import { ClueWarnings } from "@/features/story/clue-warnings";
import { getWorld } from "@/features/worlds/data";
import { early } from "@/lib/early";
import { pageTitle } from "@/lib/site";

export const metadata: Metadata = { title: pageTitle("Story") };

type Props = PageProps<"/w/[worldId]/c/[campaignId]/story">;

export default function StoryPage(props: Props) {
  return (
    <Story {...props} />
  );
}

async function Story({ params, searchParams }: Props) {
  const [{ worldId, campaignId }, sp] = await Promise.all([params, searchParams]);
  const pick = typeof sp.pick === "string" ? sp.pick : undefined;
  const load = early(Promise.all([campaignStory(campaignId), listSessions(campaignId)]));
  const world = await getWorld(worldId);
  if (!world?.campaigns.some((c) => c.id === campaignId)) notFound();
  const [story, sessions] = await load;
  const current = sessions.find((s) => s.status !== "played")?.number ?? (sessions[0]?.number ?? 0) + 1;
  const revealed = story.filter((s) => s.type === "secret" && s.status === "revealed");
  return (
    <>
      <main className="flex w-full max-w-6xl flex-col gap-6 px-4 sm:px-8 py-6">
        <ClueWarnings ctx={{ worldId, campaignId }} rows={story} />
        <StoryBoard
          worldId={worldId}
          campaignId={campaignId}
          threads={threadStatus(story, current)}
          secrets={[...carryForwardSecrets(story, 1000), ...carryForwardSecrets([...revealed.map((r) => ({ ...r, status: "hidden" })), ...story.filter((r) => r.type === "clue")], 1000).map((r) => ({ ...r, status: "revealed" }))]}
          clues={story.filter((r) => r.type === "clue")}
          pick={pick}
          base={`/w/${worldId}/c/${campaignId}/story`}
        />
      </main>
    </>
  );
}
