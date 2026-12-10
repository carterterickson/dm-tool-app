import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { entityIndex } from "@/features/lore/data";
import { listModelRequests } from "@/features/models3d/data";
import { EntryPicker } from "@/features/models3d/entry-picker";
import { entryGroups } from "@/features/models3d/groups";
import { ModelQueue, type QueueTripo } from "@/features/models3d/queue";
import { tripoAccount, worldTries } from "@/features/models3d/tripo/data";
import { getWorld } from "@/features/worlds/data";
import { pageTitle } from "@/lib/site";

export const metadata: Metadata = { title: pageTitle("3D models") };

type Props = PageProps<"/w/[worldId]/assets/models">;

export default function ModelsPage(props: Props) {
  return (
    <Models {...props} />
  );
}

async function Models({ params }: Props) {
  const { worldId } = await params;
  const world = await getWorld(worldId);
  if (!world) notFound();
  const [rows, index, account, tries] = await Promise.all([listModelRequests(worldId), entityIndex(worldId), tripoAccount(), worldTries(worldId, 60)]);
  const LABEL = { sending: "Waiting its turn", queued: "Queued at SERVICE", running: "SERVICE is building", saving: "Saving" } as const;
  const working: QueueTripo["working"] = {};
  const failed: QueueTripo["failed"] = {};
  const seen = new Set<string>();
  // Tries come newest first: the newest try per request decides what the list shows.
  for (const t of tries) {
    if (seen.has(t.request_id)) continue;
    seen.add(t.request_id);
    if (t.status in LABEL) working[t.request_id] = { label: LABEL[t.status as keyof typeof LABEL].replace("SERVICE", t.provider === "rapid" ? "Rapid Assets" : "Tripo"), progress: t.status === "running" ? t.progress : null, preset: t.preset };
    else if (t.status === "failed") failed[t.request_id] = t.error || "No reason was given.";
  }
  return (
    <>
      <div className="flex w-full max-w-5xl flex-col gap-6 px-4 py-4 sm:px-8 sm:py-6">
        <header className="flex flex-col gap-1">
        </header>
        <EntryPicker groups={entryGroups(index)} href={`/w/${worldId}/assets/models/new?entity={id}`} />
        <ModelQueue worldId={worldId} rows={rows} tripo={{ account, working, failed }} />
      </div>
    </>
  );
}
