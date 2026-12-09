import type { Metadata } from "next";
import { pageTitle } from "@/lib/site";
import { Frame } from "../frame";
import { StartAiPreview } from "./preview";

export const metadata: Metadata = { title: pageTitle("Start a campaign preview with AI") };

export default function Page() {
  return (
    <Frame>
      <h1 className="text-2xl font-semibold tracking-tight">Start the campaign</h1>
      <StartAiPreview />
    </Frame>
  );
}
