import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { BackLink } from "@/components/ui/back-link";
import { typeDef } from "@/features/lore/registry";
import { getModelRequest } from "@/features/models3d/data";
import { entryContext } from "@/features/models3d/prefill";
import { RequestFlow } from "@/features/models3d/request-flow";
import { getWorld } from "@/features/worlds/data";
import { pageTitle } from "@/lib/site";
import { PageSkeleton } from "@/components/ui/page-skeleton";

export const metadata: Metadata = { title: pageTitle("Edit 3D model request") };

type Props = PageProps<"/w/[worldId]/assets/models/[requestId]/edit">;

export default function EditRequestPage(props: Props) {
  return (
    <Suspense fallback={<PageSkeleton label="Loading…" />}>
      <EditRequest {...props} />
    </Suspense>
  );
}

async function EditRequest({ params }: Props) {
  const { worldId, requestId } = await params;
  const [data, world] = await Promise.all([getModelRequest(requestId), getWorld(worldId)]);
  if (!data || !world || data.req.world_id !== worldId || !data.req.entity_id) notFound();
  const { req, entry } = data;
  return (
    <main className="mx-auto flex w-full max-w-6xl flex-col gap-4 p-4 sm:p-6">
      <BackLink href={`/w/${worldId}/assets/models/${requestId}`} label={req.name} />
      <h1 className="text-2xl font-semibold tracking-tight">Edit the request</h1>
      <RequestFlow
        mode="dm"
        worldId={worldId}
        campaignId={req.campaign_id ?? undefined}
        worldName={world.name}
        entry={{ id: req.entity_id!, name: req.name, typeLabel: entry ? typeDef(entry.type).label : "Entry", pictureUrl: entry?.pictureUrl ?? null, context: entry ? entryContext(entry) : [] }}
        initial={{ id: req.id, kind: req.kind, answers: req.answers, hidden: data.hidden }}
        doneHref={`/w/${worldId}/assets/models/{id}`}
      />
    </main>
  );
}
