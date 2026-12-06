import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ShellFrame } from "@/features/shell/app-shell";
import { pageTitle } from "@/lib/site";
import { CockpitPreview } from "../cockpit/preview";
import { C, index, W, worlds } from "../sample";
import { sampleScenes } from "../scenes/sample";

export const metadata: Metadata = { title: pageTitle("Cockpit preview, seven players") };

/** The cockpit with a full table of seven PCs, to check the party strip fits. */
export default function Page() {
  if (process.env.VERCEL_ENV === "production") notFound();
  return (
    <ShellFrame worlds={worlds} worldId={W} campaignId={C} area="run" paletteIndex={index}>
      <CockpitPreview scenes={sampleScenes} bigParty />
    </ShellFrame>
  );
}
