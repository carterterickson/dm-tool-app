import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { restoreRevision } from "@/features/history/actions";
import { recentlyChanged, trash } from "@/features/history/data";
import { activity } from "@/features/history/diff";
import { WorldHistory } from "@/features/history/history-views";
import { getWorld } from "@/features/worlds/data";
import { pageTitle } from "@/lib/site";
import { PageSkeleton } from "@/components/ui/page-skeleton";

export const metadata: Metadata = { title: pageTitle("Changes & trash") };

type Props = PageProps<"/w/[worldId]/history">;

export default function Page(props: Props) {
  return (
    <Suspense fallback={<PageSkeleton label="Loading…" />}>
      <History {...props} />
    </Suspense>
  );
}

async function History({ params }: Props) {
  const { worldId } = await params;
  const world = await getWorld(worldId);
  if (!world) notFound();
  const [{ since, rows }, deleted] = await Promise.all([recentlyChanged(worldId), trash(worldId).catch(() => [])]);
  return (
    <>
      <main className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 py-6">
        <div className="flex flex-col gap-1">
          <Link href={`/w/${worldId}`} className="eyebrow self-start hover:text-text">
            {world.name}
          </Link>
          <h1 className="text-2xl font-semibold tracking-tight">Changes &amp; trash</h1>
        </div>
        <WorldHistory worldId={worldId} items={activity(rows, deleted, since)} trash={deleted} restore={restoreRevision} />
      </main>
    </>
  );
}
