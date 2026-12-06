import { BackLink } from "@/components/ui/back-link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { restoreRevision } from "@/features/history/actions";
import { revisionsFor } from "@/features/history/data";
import { snapshotOf } from "@/features/history/diff";
import { VersionHistory } from "@/features/history/history-views";
import { getEntity } from "@/features/lore/data";
import { pageTitle } from "@/lib/site";
import { PageSkeleton } from "@/components/ui/page-skeleton";

export const metadata: Metadata = { title: pageTitle("History") };

type Props = PageProps<"/w/[worldId]/lore/[entityId]/history">;

export default function Page(props: Props) {
  return (
    <Suspense fallback={<PageSkeleton label="Loading…" />}>
      <History {...props} />
    </Suspense>
  );
}

async function History({ params }: Props) {
  const { worldId, entityId } = await params;
  const data = await getEntity(entityId);
  if (!data || data.entity.world_id !== worldId) notFound();
  const versions = await revisionsFor(entityId).catch(() => []);
  const current = snapshotOf(data.entity, { md: data.dm.md, fields: data.dm.fields });
  return (
    <>
      <main className="mx-auto flex w-full max-w-4xl flex-col gap-4 px-4 py-6">
        <div className="flex flex-col gap-1">
          <BackLink href={`/w/${worldId}/lore/${entityId}`} label={data.entity.name} />
          <h1 className="text-2xl font-semibold tracking-tight">History</h1>
          <p className="text-sm text-muted">Up to 30 earlier versions. A burst of edits within 10 minutes counts as one.</p>
        </div>
        <VersionHistory
          worldId={worldId}
          entityId={entityId}
          current={current}
          versions={versions.map((v) => ({ id: v.id, at: v.created_at, snapshot: snapshotOf(v.entity, v.secret) }))}
          restore={restoreRevision}
        />
      </main>
    </>
  );
}
