import type { Metadata } from "next";
import { makeResolver } from "@/features/lore/resolver";
import { Chronicle } from "@/features/memory/views";
import { pageTitle } from "@/lib/site";
import { Frame, Head } from "../frame";
import { index, sessions, W } from "../sample";

export const metadata: Metadata = { title: pageTitle("Chronicle preview") };

export default function Page() {
  return (
    <Frame>
      <Head title="Salt and Ash: the story so far" />
      <Chronicle sessions={sessions} resolve={makeResolver(W, index)} base="/dev/m2" />
    </Frame>
  );
}
