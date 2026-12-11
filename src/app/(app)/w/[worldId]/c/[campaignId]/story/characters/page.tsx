import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CharactersBoard } from "@/features/story/characters-board";
import { livingStory, pcLinks, spotlightEvents } from "@/features/story/data";
import { getWorld } from "@/features/worlds/data";
import { pageTitle } from "@/lib/site";

export const metadata: Metadata = { title: pageTitle("Character arcs") };

type Props = PageProps<"/w/[worldId]/c/[campaignId]/story/characters">;

export default function Page(props: Props) {
  return (
    <Body {...props} />
  );
}

async function Body({ params, searchParams }: Props) {
  const { worldId, campaignId } = await params;
  const sp = await searchParams;
  const world = await getWorld(worldId);
  if (!world?.campaigns.some((c) => c.id === campaignId)) notFound();
  const ctx = { worldId, campaignId };
  const { rows, sessions } = await livingStory(worldId, campaignId);
  const pcIds = rows.filter((r) => r.type === "pc").map((r) => r.id);
  const [events, links] = await Promise.all([spotlightEvents(campaignId, pcIds), pcLinks(pcIds)]);
  return (
    <>
      <main className="flex w-full max-w-6xl flex-col gap-6 px-4 sm:px-8 py-6">
        <CharactersBoard ctx={ctx} rows={rows} events={events} sessions={sessions} links={links} pick={typeof sp.pc === "string" ? sp.pc : undefined} base={`/w/${worldId}/c/${campaignId}/story/characters`} />
      </main>
    </>
  );
}
