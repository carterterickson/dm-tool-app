import { CampaignClock } from "@/features/story/campaign-clock";
import { describeDate } from "@/features/story/campaign-date";
import { PRESETS } from "@/features/worldbuilding/calendar";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ShellFrame } from "@/features/shell/app-shell";
import { TableStory } from "@/features/story/table-story";
import { rows } from "../../m3/sample";
import { pageTitle } from "@/lib/site";
import { C, index, W, worlds } from "../sample";
import { CockpitPreview } from "./preview";
import { sampleScenes } from "../scenes/sample";

export const metadata: Metadata = { title: pageTitle("Cockpit preview") };

export default function Page() {
  if (process.env.VERCEL_ENV === "production") notFound();
  return (
    <ShellFrame worlds={worlds} worldId={W} campaignId={C} area="run" paletteIndex={index}>
      <CockpitPreview
        scenes={sampleScenes}
        extra={
          <>
            <CampaignClock worldId={W} campaignId={C} hasCalendar date={describeDate(PRESETS.twelve.fields, "14 Highsun 1490")} preview />
            <TableStory ctx={{ worldId: W, campaignId: C }} rows={rows} preview />
          </>
        }
      />
    </ShellFrame>
  );
}
