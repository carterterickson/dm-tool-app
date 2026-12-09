import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { z } from "zod";
import { BackLink } from "@/components/ui/back-link";
import { typeDef } from "@/features/lore/registry";
import { kindForEntry } from "@/features/models3d/catalog";
import { entryForRequest } from "@/features/models3d/data";
import { entryContext } from "@/features/models3d/prefill";
import { RequestFlow } from "@/features/models3d/request-flow";
import { getWorld } from "@/features/worlds/data";
import { pageTitle } from "@/lib/site";
import { PageSkeleton } from "@/components/ui/page-skeleton";

export const metadata: Metadata = { title: pageTitle("New 3D model request") };

type Props = PageProps<"/w/[worldId]/assets/models/new">;

export default function NewModelPage(props: Props) {
  return (
    <Suspense fallback={<PageSkeleton label="Loading…" />}>
      <NewModel {...props} />
    </Suspense>
  );
}

async function NewModel({ params, searchParams }: Props) {
  const [{ worldId }, sp] = await Promise.all([params, searchParams]);
  const entityId = z.uuid().safeParse(sp.entity);
  if (!entityId.success) redirect(`/w/${worldId}/assets/models`);
  const [world, entry] = await Promise.all([getWorld(worldId), entryForRequest(entityId.data)]);
  if (!world || !entry || entry.worldId !== worldId) notFound();
  const medium = sp.medium === "picture" ? "picture" : "model";
  return (
    <main className="mx-auto flex w-full max-w-6xl flex-col gap-4 p-4 sm:p-6">
      <BackLink href={`/w/${worldId}/assets/models`} label="3D models" />
      <h1 className="text-2xl font-semibold tracking-tight">{medium === "picture" ? `Picture of ${entry.name}` : "3D model request"}</h1>
      <RequestFlow
        mode="dm"
        worldId={worldId}
        worldName={world.name}
        entry={{ id: entry.id, name: entry.name, typeLabel: typeDef(entry.type).label, pictureUrl: entry.pictureUrl, context: entryContext(entry) }}
        initial={{ kind: kindForEntry(entry.type, entry.name, entry.tags), answers: {} }}
        medium={medium}
        doneHref={`/w/${worldId}/assets/models/{id}`}
      />
    </main>
  );
}
