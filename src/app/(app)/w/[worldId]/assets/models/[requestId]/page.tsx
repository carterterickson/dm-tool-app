import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { BackLink } from "@/components/ui/back-link";
import { getModelRequest } from "@/features/models3d/data";
import { ModelReview } from "@/features/models3d/review";
import { requestTries, tripoAccount } from "@/features/models3d/tripo/data";
import { pageTitle } from "@/lib/site";
import { PageSkeleton } from "@/components/ui/page-skeleton";

export const metadata: Metadata = { title: pageTitle("3D model request") };

type Props = PageProps<"/w/[worldId]/assets/models/[requestId]">;

export default function RequestPage(props: Props) {
  return (
    <Suspense fallback={<PageSkeleton label="Loading…" />}>
      <Request {...props} />
    </Suspense>
  );
}

async function Request({ params }: Props) {
  const { worldId, requestId } = await params;
  const [data, account, tries] = await Promise.all([getModelRequest(requestId), tripoAccount(), requestTries(requestId)]);
  if (!data || data.req.world_id !== worldId || !tries) notFound();
  return (
    <main className="mx-auto flex w-full max-w-6xl flex-col gap-4 p-4 sm:p-6">
      <BackLink href={`/w/${worldId}/assets/models`} label="3D models" />
      <ModelReview worldId={worldId} req={data.req} brief={data.brief} entryHref={data.req.entity_id ? `/w/${worldId}/lore/${data.req.entity_id}` : null} modelUrl={data.modelUrl} tripo={{ account, ...tries }} />
    </main>
  );
}
