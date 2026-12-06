import type { Metadata } from "next";
import { SessionTabs } from "@/features/memory/views";
import { pageTitle } from "@/lib/site";
import { Frame, Head } from "../frame";
import { RecapPreview } from "../preview";
import { index, recap, S, W } from "../sample";

export const metadata: Metadata = { title: pageTitle("Recap preview") };

export default function Page() {
  return (
    <Frame wide>
      <Head title="Recap · Session 5: Smoke over the mill" />
      <SessionTabs base="/dev/m2" sessionId={S} current="recap" />
      <RecapPreview sessionId={S} worldId={W} campaignName="Salt and Ash" title="Salt and Ash · Session 5: Smoke over the mill" initial={recap} sharedAt={null} index={index} />
    </Frame>
  );
}
