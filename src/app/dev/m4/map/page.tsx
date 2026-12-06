import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ShellFrame } from "@/features/shell/app-shell";
import { pageTitle } from "@/lib/site";
import { C, index, W, worlds } from "../../m1/sample";
import { MapPreview } from "./preview";

export const metadata: Metadata = { title: pageTitle("Battle map preview") };

export default function Page() {
  if (process.env.VERCEL_ENV === "production") notFound();
  return (
    <ShellFrame worlds={worlds} worldId={W} campaignId={C} area="maps" paletteIndex={index}>
      <MapPreview />
    </ShellFrame>
  );
}
