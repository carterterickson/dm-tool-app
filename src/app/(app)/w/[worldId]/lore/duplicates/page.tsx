import { BackLink } from "@/components/ui/back-link";
import type { Metadata } from "next";
import { Suspense } from "react";
import { listEntities } from "@/features/lore/data";
import { customLabels } from "@/features/lore/connections";
import { findDuplicates, withoutSettled } from "@/features/lore/duplicates";
import { settledPairs, usedLabels } from "@/features/lore/relations-data";
import { DuplicateList } from "@/features/lore/duplicate-list";
import { LORE_TYPES } from "@/features/lore/registry";
import { pageTitle } from "@/lib/site";

export const metadata: Metadata = { title: pageTitle("Possible duplicates") };

type Props = PageProps<"/w/[worldId]/lore/duplicates">;

export default function Page(props: Props) {
  return (
    <Suspense fallback={<p className="px-4 py-8 text-muted">Loading…</p>}>
      <Duplicates {...props} />
    </Suspense>
  );
}

async function Duplicates({ params }: Props) {
  const { worldId } = await params;
  const [entries, settled, labels] = await Promise.all([listEntities(worldId, { types: LORE_TYPES.map((t) => t.key) }), settledPairs(worldId), usedLabels(worldId)]);
  const pairs = withoutSettled(findDuplicates(entries), settled);
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-col gap-4 px-4 py-6">
      <div className="flex flex-col gap-1">
        <BackLink href={`/w/${worldId}/lore`} label="Lore" />
        <h1 className="text-2xl font-semibold tracking-tight">Possible duplicates</h1>
        <p className="text-sm text-muted">Same or similar names and aliases. Merge the real duplicates (every link, appearance and note is kept). Mark the rest Not duplicates, or Related to link them, and they leave this list.</p>
      </div>
      <DuplicateList worldId={worldId} pairs={pairs} custom={customLabels(labels)} />
    </main>
  );
}
