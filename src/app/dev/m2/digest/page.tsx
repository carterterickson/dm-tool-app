import type { Metadata } from "next";
import { makeResolver } from "@/features/lore/resolver";
import { buildDigest } from "@/features/memory/digest";
import { Digest } from "@/features/memory/views";
import { threadStatus } from "@/features/sessions/prep";
import { pageTitle } from "@/lib/site";
import { Frame, Head } from "../frame";
import { appearances, events, index, sessions, story, W } from "../sample";

export const metadata: Metadata = { title: pageTitle("Digest preview") };

export default function Page() {
  const digest = buildDigest({ sessions, events, appearances, entities: index, range: 3 });
  return (
    <Frame>
      <Head title="Salt and Ash: the campaign so far" />
      <Digest digest={digest} threads={threadStatus(story, 6)} resolve={makeResolver(W, index)} worldId={W} base="/dev/m2" />
    </Frame>
  );
}
