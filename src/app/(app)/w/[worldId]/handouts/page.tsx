import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { z } from "zod";
import { imageChoices, listHandouts } from "@/features/assets/data";
import { LiveHandoutStudio } from "@/features/handouts/live-studio";
import { entityIndex } from "@/features/lore/data";
import { dmHandouts, dmPlayersPage } from "@/features/players/data";
import { sharingCampaign } from "@/features/players/sharing";
import { getWorld } from "@/features/worlds/data";
import { pageTitle } from "@/lib/site";

export const metadata: Metadata = { title: pageTitle("Handouts") };

type Props = PageProps<"/w/[worldId]/handouts">;

export default function HandoutsPage(props: Props) {
  return (
    <Handouts {...props} />
  );
}

/**
 * ?s=<sessionId>: revealing a handout logs its clue as found in that session. ?campaign=<id>: whose
 * players the Give to row reaches (usage test pick: one Give to row; the separate Share box is gone).
 */
async function Handouts({ params, searchParams }: Props) {
  const { worldId } = await params;
  const sp = await searchParams;
  const sessionId = z.uuid().safeParse(sp.s).success ? (sp.s as string) : null;
  const world = await getWorld(worldId);
  if (!world) notFound();
  const c = sharingCampaign(world, sp.campaign);
  const [rows, images, index, people, shareable] = await Promise.all([
    listHandouts(worldId),
    imageChoices(worldId),
    entityIndex(worldId),
    c ? dmPlayersPage(c.id).then((d) => d.people).catch(() => []) : Promise.resolve([]),
    c ? dmHandouts(c.id).then((d) => d.assets).catch(() => []) : Promise.resolve([]),
  ]);
  const clues = index.filter((e) => e.type === "clue" || e.type === "secret").map((e) => ({ id: e.id, name: e.name, type: e.type }));
  const src = new Map(images.map((i) => [i.id, i.src]));
  const files = shareable.map((a) => ({ id: a.id, name: a.name, kind: a.kind, src: src.get(a.id) ?? null }));
  return (
    <LiveHandoutStudio
      worldId={worldId}
      initial={rows}
      images={images}
      clues={clues}
      sessionId={sessionId}
      files={files}
      campaign={c ? { id: c.id, name: c.name, people: people.map((p) => ({ user_id: p.user_id, display_name: p.display_name })) } : undefined}
    />
  );
}
