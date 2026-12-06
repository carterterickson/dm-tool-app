import type { Metadata } from "next";
import Link from "next/link";
import { consequencesFor } from "@/features/memory/consequences";
import { previouslyOn } from "@/features/memory/recap";
import { ConsequencesDue } from "@/features/memory/views";
import { pageTitle } from "@/lib/site";
import { Frame, Head } from "../frame";
import { C, id, recap, story, W } from "../sample";

export const metadata: Metadata = { title: pageTitle("Remember preview") };

export default function Page() {
  const cons = consequencesFor(story, { sessionNumber: 6, locationId: id(22) });
  const card = "flex flex-col gap-1 rounded-lg border border-border bg-surface p-4 hover:border-accent";
  const label = "eyebrow";
  return (
    <Frame>
      <Head title="Remember" sub="After a session: debrief, recap. Before one: quiz and digest." />
      <Link href="/dev/m2/debrief" className="flex flex-col gap-1 rounded-lg border border-accent bg-accent-soft p-4">
        <span className={label}>Needs a debrief</span>
        <span className="text-lg font-semibold">Session 5: Smoke over the mill</span>
        <span className="text-sm text-muted">Approve who showed up, keep improvised NPCs, draft the recap.</span>
      </Link>
      <div className="grid gap-3 sm:grid-cols-3">
        <Link href="/dev/m2/quiz" className={card}><span className={label}>Memory quiz</span><span className="text-2xl font-semibold">8</span><span className="text-sm text-muted">cards ready · 14 in total</span></Link>
        <Link href="/dev/m2/digest" className={card}><span className={label}>Digest</span><span className="text-lg font-semibold">Last 3 sessions</span><span className="text-sm text-muted">Top events, threads, who&apos;s around</span></Link>
        <Link href="/dev/m2/chronicle" className={card}><span className={label}>Chronicle</span><span className="text-lg font-semibold">2 recaps</span><span className="text-sm text-muted">The whole story so far</span></Link>
      </div>
      <figure className="flex flex-col gap-2 rounded-lg border border-border bg-surface p-4">
        <figcaption className={label}>Previously on, for session 6</figcaption>
        <blockquote className="text-lg leading-relaxed">{previouslyOn(recap, "Salt and Ash")}</blockquote>
      </figure>
      <ConsequencesDue due={cons.due} watch={cons.watch} worldId={W} campaignId={C} />
    </Frame>
  );
}
