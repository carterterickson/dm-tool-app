import { BackLink } from "@/components/ui/back-link";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { entityIndex, getEntity } from "@/features/lore/data";
import type { MergeSide } from "@/features/lore/duplicates";
import { mergeEntities } from "@/features/lore/merge-actions";
import { MergeForm } from "@/features/lore/merge-form";
import { typeDef } from "@/features/lore/registry";
import { pageTitle } from "@/lib/site";

export const metadata: Metadata = { title: pageTitle("Merge entries") };

type Props = PageProps<"/w/[worldId]/lore/merge/[keepId]/[dropId]">;

export default function Page(props: Props) {
  return (
    <Suspense fallback={<p className="px-4 py-8 text-muted">Loading…</p>}>
      <Merge {...props} />
    </Suspense>
  );
}

type Loaded = NonNullable<Awaited<ReturnType<typeof getEntity>>>;
const toSide = (d: Loaded): MergeSide => ({
  id: d.entity.id,
  name: d.entity.name,
  summary: d.entity.summary ?? "",
  status: d.entity.status ?? "",
  aliases: d.entity.aliases ?? [],
  tags: d.entity.tags ?? [],
  md: d.open.md ?? "",
  dmMd: d.dm.md ?? "",
  fields: (d.entity.fields ?? {}) as Record<string, string>,
  dmFields: d.dm.fields ?? {},
});

async function Merge({ params }: Props) {
  const { worldId, keepId, dropId } = await params;
  const [a, b, index] = await Promise.all([getEntity(keepId), getEntity(dropId), entityIndex(worldId)]);
  if (!a || !b || a.entity.world_id !== worldId || b.entity.world_id !== worldId || keepId === dropId) notFound();
  const labels = Object.fromEntries([...typeDef(a.entity.type).fields, ...typeDef(b.entity.type).fields].map((f) => [f.key, f.label]));
  return (
    <main className="mx-auto flex w-full max-w-4xl flex-col gap-4 px-4 py-6">
      <div className="flex flex-col gap-1">
        <BackLink href={`/w/${worldId}/lore/duplicates`} label="Possible duplicates" />
        <h1 className="text-2xl font-semibold tracking-tight">Merge entries</h1>
        <p className="text-sm text-muted">
          <Link href={`/w/${worldId}/lore/merge/${dropId}/${keepId}`} className="text-accent hover:underline">
            Swap which one is kept
          </Link>
        </p>
      </div>
      <MergeForm worldId={worldId} a={toSide(a)} b={toSide(b)} labels={labels} names={Object.fromEntries(index.map((e) => [e.id, e.name]))} merge={mergeEntities} />
    </main>
  );
}
