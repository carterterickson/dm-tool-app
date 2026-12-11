import { notFound } from "next/navigation";
import { ArcsBoard } from "@/features/story/arcs-board";
import { CharactersBoard } from "@/features/story/characters-board";
import { MysteriesBoard } from "@/features/story/mysteries-board";
import { NewsSheet } from "@/features/story/news-sheet";
import { StoryTabs } from "@/features/story/ui";
import { WorldBoard } from "@/features/story/world-board";
import { ShellFrame } from "@/features/shell/app-shell";
import { C, index, links, rows, spotlightEvents, W, worlds } from "./sample";


export const VIEWS = ["arcs", "characters", "mysteries", "world", "news"] as const;

/** M3 preview pages with sample data: /dev/m3/arcs|characters|mysteries|world */
export function M3Preview({ view, pick }: { view: (typeof VIEWS)[number]; pick?: string }) {
  if (process.env.VERCEL_ENV === "production") notFound();
  const ctx = { worldId: W, campaignId: C };
  if (view === "news")
    return (
      <main className="flex flex-col gap-4 px-4 py-6">
        <NewsSheet title="The Shattered Coast Crier" rows={rows} />
      </main>
    );
  return (
    <ShellFrame worlds={worlds} worldId={W} campaignId={C} area="story" paletteIndex={index}>
      <main className="mx-auto flex w-full max-w-5xl flex-col gap-6 px-4 py-6">
        <h1 className="text-2xl font-semibold tracking-tight">{({ world: "Living world", arcs: "Story arcs", characters: "Character Arcs", mysteries: "Mysteries" } as Record<string, string>)[view] ?? "Threads and secrets"}</h1>
        <StoryTabs ctx={ctx} active={view} />
        {view === "arcs" && <ArcsBoard ctx={ctx} rows={rows} preview />}
        {view === "characters" && <CharactersBoard ctx={ctx} rows={rows} events={spotlightEvents} sessions={[1, 2, 3, 4]} links={links} preview pick={pick} base="/dev/m3/characters" />}
        {view === "mysteries" && <MysteriesBoard ctx={ctx} rows={rows} current={5} preview />}
        {view === "world" && <WorldBoard ctx={ctx} rows={rows} preview />}
      </main>
    </ShellFrame>
  );
}
