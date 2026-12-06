import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ShellFrame } from "@/features/shell/app-shell";
import { pageTitle } from "@/lib/site";
import { C, index, W, worlds } from "../../sample";
import { CockpitPreview } from "../preview";

export const metadata: Metadata = { title: pageTitle("Cockpit preview, not started") };

/** Run before the session starts: Start session asks who's playing. */
export default function Page() {
  if (process.env.VERCEL_ENV === "production") notFound();
  return (
    <ShellFrame worlds={worlds} worldId={W} campaignId={C} area="run" paletteIndex={index}>
      <CockpitPreview status="planned" />
    </ShellFrame>
  );
}
