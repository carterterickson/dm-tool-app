import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { restoreRevision } from "@/features/history/actions";
import { recentlyChanged, trash } from "@/features/history/data";
import { activity } from "@/features/history/diff";
import { WorldHistory } from "@/features/history/history-views";
import { getWorld } from "@/features/worlds/data";
import { pageTitle } from "@/lib/site";

export const metadata: Metadata = { title: pageTitle("Changes & trash") };

type Props = PageProps<"/w/[worldId]/history">;

export default function Page(props: Props) {
  return (
    <History {...props} />
  );
}

async function History({ params }: Props) {
  const { worldId } = await params;
  const world = await getWorld(worldId);
  if (!world) notFound();
  const [{ since, rows }, deleted] = await Promise.all([recentlyChanged(worldId), trash(worldId).catch(() => [])]);
  return (
    <>
      <main className="flex w-full max-w-3xl flex-col gap-6 px-4 sm:px-8 py-6">
        <WorldHistory worldId={worldId} items={activity(rows, deleted, since)} trash={deleted} restore={restoreRevision} />
      </main>
    </>
  );
}
