import type { Metadata } from "next";
import Link from "next/link";
import { pageTitle } from "@/lib/site";

export const metadata: Metadata = { title: pageTitle("How to run a session") };

const STEPS: { title: string; where: string; body: string[] }[] = [
  {
    title: "Set up once",
    where: "Worlds → your world → add a campaign",
    body: [
      "Name the world, then add a campaign. A new campaign walks you through short setup steps: pitch, truths, starting place, adventure sites, threats, its name and session zero. Skip any of them.",
      "Have notes already? Lore → Import notes reads an Obsidian vault, Markdown files or Google Docs exports.",
      "Add each player character as a PC in Lore so the cockpit can track them.",
    ],
  },
  {
    title: "Prep (about 30 minutes)",
    where: "Prep tab → next session",
    body: [
      "The prep sheet follows the Lazy DM steps: review the characters, a strong start, potential scenes, secrets and clues, places, NPCs, monsters and rewards.",
      "Type @ to link people and places. Tick items as ready; the score shows how prepared you are.",
      "Ideas from last session's debrief sit on top as seeds. Due consequences show beside the sheet.",
    ],
  },
  {
    title: "Run the table",
    where: "Run tab (the cockpit)",
    body: [
      "Left: the agenda, tick things off as they happen. Middle: combat or notes. Right: search, dice, tables and music.",
      "Off-script? The lifeline makes a quick NPC, place, rumor, encounter or complication. Save the good ones; they're tagged as improvised.",
      "Jot notes with @ links as you go. Starting initiative switches the music to combat if you set a combat mood.",
    ],
  },
  {
    title: "Debrief (5 minutes, right after)",
    where: "Mark the session played",
    body: [
      "The debrief proposes who and what showed up from your notes. Keep, skip or relabel each one.",
      "Decide what to keep from what you made up, note what changed in the world, and add ideas for next time.",
    ],
  },
  {
    title: "Recap and remember",
    where: "Remember tab",
    body: [
      "The recap drafts itself from the debrief. Trim it and copy it to the group chat, or read the \"Previously on…\" version aloud.",
      "Before the next session, a 2-minute quiz brings back names you're about to need.",
    ],
  },
];

/** How to run a session with this tool (T-14.05.03). Public so it can be read before signing in. */
export default function GuidePage() {
  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-6 px-4 py-10">
      <div className="flex flex-col gap-1">
        <h1 className="text-3xl font-semibold tracking-tight">How to run a session</h1>
        <p className="text-muted">Five steps, from a blank world to the group-chat recap.</p>
      </div>
      <ol className="flex flex-col gap-4">
        {STEPS.map((s, i) => (
          <li key={s.title} className="flex gap-3 rounded-lg border border-border bg-surface p-4">
            <span aria-hidden className="flex size-8 shrink-0 items-center justify-center rounded-full bg-accent-soft font-semibold tabular-nums">
              {i + 1}
            </span>
            <div className="flex min-w-0 flex-col gap-1">
              <h2 className="text-lg font-semibold">{s.title}</h2>
              <p className="text-sm text-muted">{s.where}</p>
              <ul className="mt-1 flex list-disc flex-col gap-1 pl-5">
                {s.body.map((b) => (
                  <li key={b}>{b}</li>
                ))}
              </ul>
            </div>
          </li>
        ))}
      </ol>
      <Link href="/worlds" className="self-start text-accent underline">
        Go to your worlds
      </Link>
    </main>
  );
}
