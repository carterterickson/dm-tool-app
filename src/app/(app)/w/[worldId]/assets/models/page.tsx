import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { entityIndex } from "@/features/lore/data";
import { AssetTabs } from "@/features/models3d/asset-tabs";
import { listModelRequests } from "@/features/models3d/data";
import { EntryPicker } from "@/features/models3d/entry-picker";
import { entryGroups } from "@/features/models3d/groups";
import { ModelQueue } from "@/features/models3d/queue";
import { tripoAccount, worldTries } from "@/features/models3d/tripo/data";
import { getWorld } from "@/features/worlds/data";
import { pageTitle } from "@/lib/site";
import { PageSkeleton } from "@/components/ui/page-skeleton";

export const metadata: Metadata = { title: pageTitle("3D models") };

type Props = PageProps<"/w/[worldId]/assets/models">;

export default function ModelsPage(props: Props) {
  return (
    <Suspense fallback={<PageSkeleton label="Loading 3D models…" />}>
      <Models {...props} />
    </Suspense>
  );
}

async function Models({ params }: Props) {
  const { worldId } = await params;
  const world = await getWorld(worldId);
  if (!world) notFound();
  const [rows, index, account, tries] = await Promise.all([listModelRequests(worldId), entityIndex(worldId), tripoAccount(), worldTries(worldId, 60)]);
  const LABEL = { sending: "Waiting its turn", queued: "Queued at Tripo", running: "Tripo is building", saving: "Saving" } as const;
  const working = Object.fromEntries(tries.flatMap((t) => (t.status in LABEL ? [[t.request_id, `${LABEL[t.status as keyof typeof LABEL]}${t.status === "running" ? ` ${t.progress}%` : ""}`]] : [])));
  const waiting = rows.filter((r) => r.status === "waiting").length;
  return (
    <>
      <AssetTabs worldId={worldId} active="models" waiting={waiting} />
      <div className="mx-auto flex w-full max-w-4xl flex-col gap-6 p-4 sm:p-6">
        <header className="flex flex-col gap-1">
          <h1 className="text-2xl font-semibold tracking-tight">3D models</h1>
          <p className="max-w-prose text-sm text-muted">
            Requests from you and your players. Approve one and it joins the build list; Tripo or Claude in Blender builds it, and the finished model shows on the entry, in the players’ wiki once they know it, and on the TV.
          </p>
        </header>
        <EntryPicker groups={entryGroups(index)} href={`/w/${worldId}/assets/models/new?entity={id}`} />
        <ModelQueue worldId={worldId} rows={rows} tripo={{ account, working }} />
      </div>
    </>
  );
}
