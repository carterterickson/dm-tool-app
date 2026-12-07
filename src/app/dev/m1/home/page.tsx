import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ShellFrame } from "@/features/shell/app-shell";
import { CampaignHome } from "@/features/sessions/campaign-home";
import { readPrep, seedPrepFromStory, stepScore, threadStatus } from "@/features/sessions/prep";
import { arcsInPlay, rankPcs, worldToMove } from "@/features/home/plan";
import { pageTitle } from "@/lib/site";
import { C, index, prepText, S, story, W, worlds } from "../sample";

export const metadata: Metadata = { title: pageTitle("Campaign home preview") };

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

export default function Page() {
  if (process.env.VERCEL_ENV === "production") notFound();
  return (
    <ShellFrame worlds={worlds} worldId={W} campaignId={C} area="home" paletteIndex={index}>
      <CampaignHome
        worldId={W}
        worldName="The Shattered Coast"
        campaign={{ id: C, name: "Salt and Ash", summary: "Smugglers, a burned mill and a guild that owns the harbor." }}
        sessions={[
          { id: id(506), number: 6, title: "Into the marsh", status: "planned", play_date: "2026-12-05" },
          { id: S, number: 5, title: "Smoke over the mill", status: "played", play_date: "2026-11-28", recap: "Goblins in the mill ashes; Captain Marrow is alive." },
          { id: id(504), number: 4, title: "The Grey Lady", status: "played", play_date: "2026-11-21", recap: "Met Ysolde Varn. Rook carried Brann out of the burning Eel." },
          { id: id(503), number: 3, title: "Fog on the stilts", status: "played", play_date: "2026-11-14", recap: "Arrived in Duskport. Mira's patron spoke in a dream." },
        ]}
        prep={{ ...stepScore(seedPrepFromStory(readPrep({ ...prepText, done: ["strong_start"] }), story)), step: { number: 4, title: "Pull from the idea shelf" } }}
        threads={threadStatus(story, 6)}
        arcs={arcsInPlay(story)}
        pcs={rankPcs(story.filter((r) => r.type === "pc"), [])}
        world={worldToMove(story)}
        worldTurnReady={false}
        waiting={2}
      />
    </ShellFrame>
  );
}
