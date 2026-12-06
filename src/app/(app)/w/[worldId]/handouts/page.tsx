import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { z } from "zod";
import { imageChoices, listHandouts } from "@/features/assets/data";
import { LiveHandoutStudio } from "@/features/handouts/live-studio";
import { entityIndex } from "@/features/lore/data";
import { getWorld } from "@/features/worlds/data";
import { ShareHandouts } from "@/features/players/sharing";
import { pageTitle } from "@/lib/site";
import { PageSkeleton } from "@/components/ui/page-skeleton";

export const metadata: Metadata = { title: pageTitle("Handouts") };

type Props = PageProps<"/w/[worldId]/handouts">;

export default function HandoutsPage(props: Props) {
  return (
    <Suspense fallback={<PageSkeleton label="Loading handouts…" />}>
      <Handouts {...props} />
    </Suspense>
  );
}

/** ?s=<sessionId>: revealing a handout logs its clue as found in that session. */
async function Handouts({ params, searchParams }: Props) {
  const { worldId } = await params;
  const sp = await searchParams;
  const sessionId = z.uuid().safeParse(sp.s).success ? (sp.s as string) : null;
  const world = await getWorld(worldId);
  if (!world) notFound();
  const [rows, images, index] = await Promise.all([listHandouts(worldId), imageChoices(worldId), entityIndex(worldId)]);
  const clues = index.filter((e) => e.type === "clue" || e.type === "secret").map((e) => ({ id: e.id, name: e.name, type: e.type }));
  return (
    <>
      <LiveHandoutStudio worldId={worldId} initial={rows} images={images} clues={clues} sessionId={sessionId} />
      <Suspense fallback={null}>
        <ShareHandouts world={world} query={sp.campaign} />
      </Suspense>
    </>
  );
}
