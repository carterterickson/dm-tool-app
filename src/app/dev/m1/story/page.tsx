import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { carryForwardSecrets, threadStatus } from "@/features/sessions/prep";
import { StoryBoard } from "@/features/sessions/story-board";
import { ShellFrame } from "@/features/shell/app-shell";
import { pageTitle } from "@/lib/site";
import { ClueWarnings } from "@/features/story/clue-warnings";
import { rows as m3 } from "../../m3/sample";
import { C, index, story, W, worlds } from "../sample";

export const metadata: Metadata = { title: pageTitle("Story preview") };

export default function Page() {
  if (process.env.VERCEL_ENV === "production") notFound();
  return (
    <ShellFrame worlds={worlds} worldId={W} campaignId={C} area="story" paletteIndex={index}>
      <main className="mx-auto flex w-full max-w-5xl flex-col gap-6 px-4 py-6">
        <h1 className="text-2xl font-semibold tracking-tight">Story</h1>
        <ClueWarnings ctx={{ worldId: W, campaignId: C }} rows={m3} />
        <StoryBoard preview base="/dev/m1/story" worldId={W} campaignId={C} threads={threadStatus(story, 5)} secrets={carryForwardSecrets(story, 100)} clues={story.filter((s) => s.type === "clue")} />
      </main>
    </ShellFrame>
  );
}
