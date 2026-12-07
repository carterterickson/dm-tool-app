import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { worldPortraits } from "@/features/assets/data";
import { entityIndex, listEntities, tagCounts } from "@/features/lore/data";
import { findDuplicates, withoutSettled } from "@/features/lore/duplicates";
import { settledPairs } from "@/features/lore/relations-data";
import { LoreList } from "@/features/lore/lore-list";
import { LORE_TYPES } from "@/features/lore/registry";
import { shelfByKey } from "@/features/lore/shelves";
import { getWorld } from "@/features/worlds/data";
import { pageTitle } from "@/lib/site";
import { PageSkeleton } from "@/components/ui/page-skeleton";

export const metadata: Metadata = { title: pageTitle("Lore") };

type Props = PageProps<"/w/[worldId]/lore">;

export default function LorePage(props: Props) {
  return (
    <Suspense fallback={<PageSkeleton label="Loading lore…" />}>
      <Lore {...props} />
    </Suspense>
  );
}

async function Lore({ params, searchParams }: Props) {
  const { worldId } = await params;
  const sp = await searchParams;
  const type = typeof sp.type === "string" ? sp.type : undefined;
  const tag = typeof sp.tag === "string" ? sp.tag : undefined;
  // A shelf (People & cultures, Places…) is a set of types; a type picked inside it wins.
  const shelf = type ? undefined : shelfByKey(typeof sp.shelf === "string" ? sp.shelf : undefined);
  const world = await getWorld(worldId);
  if (!world) notFound();
  const [all, index, portraits, settled] = await Promise.all([
    listEntities(worldId, { types: LORE_TYPES.map((t) => t.key) }),
    type || tag || shelf ? Promise.resolve(undefined) : entityIndex(worldId),
    worldPortraits(worldId).catch(() => ({})),
    settledPairs(worldId).catch(() => new Set<string>()),
  ]);
  const counts: Record<string, number> = {};
  for (const r of all) counts[r.type] = (counts[r.type] ?? 0) + 1;
  // Same count as the Possible duplicates page: pairs marked Not duplicates or Related don't count (#309).
  const dupes = withoutSettled(findDuplicates(all), settled).length;
  const rows = all.filter((r) => (!type || r.type === type) && (!shelf || shelf.types.includes(r.type)) && (!tag || r.tags.includes(tag)));
  return (
    <>
      <main className="mx-auto flex w-full max-w-4xl flex-col gap-6 px-4 py-6 xl:max-w-6xl">
        {dupes > 0 && (
          <Link href={`/w/${worldId}/lore/duplicates`} className="self-start rounded-md border border-warn px-3 py-1.5 text-sm hover:bg-surface-2">
            {dupes === 1 ? "1 possible duplicate" : `${dupes} possible duplicates`} · Review
          </Link>
        )}
        <LoreList worldId={worldId} rows={rows} type={type} shelf={shelf} tag={tag} tags={tagCounts(all)} counts={counts} known={index} portraits={portraits} />
        <Link href={`/w/${worldId}/import`} className="text-sm text-muted hover:underline">
          Bring in notes from Obsidian, Markdown or Google Docs
        </Link>
        <Link href={`/w/${worldId}/lore/graph`} className="text-sm text-muted hover:underline">
          Relationship graph: who is tied to whom
        </Link>
        <Link href={`/w/${worldId}/history`} className="text-sm text-muted hover:underline">
          Changes &amp; trash: what changed this week, and restore deleted entries
        </Link>
        <Link href={`/w/${worldId}/export`} className="text-sm text-muted hover:underline">
          Export this world (Markdown, JSON and files)
        </Link>
      </main>
    </>
  );
}
