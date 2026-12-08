import type { Metadata } from "next";
import { pageTitle } from "@/lib/site";
import { Frame } from "../frame";
import { SetupPreview } from "../preview";
import { C, W } from "../sample";

export const metadata: Metadata = { title: pageTitle("Setup preview with AI") };

export default function Page() {
  return (
    <Frame>
      <SetupPreview fakeAi worldId={W} campaignId={C} campaignName="Salt and Ash" />
    </Frame>
  );
}
