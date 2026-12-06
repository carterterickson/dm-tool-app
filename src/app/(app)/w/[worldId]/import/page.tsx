import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { entityIndex } from "@/features/lore/data";
import { LiveImportNotes } from "@/features/vault/live";
import { getWorld } from "@/features/worlds/data";
import { pageTitle } from "@/lib/site";
import { PageSkeleton } from "@/components/ui/page-skeleton";

export const metadata: Metadata = { title: pageTitle("Import notes") };

type Props = PageProps<"/w/[worldId]/import">;

export default function ImportPage(props: Props) {
  return (
    <Suspense fallback={<PageSkeleton label="Loading…" />}>
      <ImportBody {...props} />
    </Suspense>
  );
}

async function ImportBody({ params }: Props) {
  const { worldId } = await params;
  const [world, index] = await Promise.all([getWorld(worldId), entityIndex(worldId)]);
  if (!world) notFound();
  return (
    <>
      <main className="mx-auto flex w-full max-w-3xl flex-col gap-4 px-4 py-6">
        <div>
          <Link href={`/w/${worldId}/lore`} className="eyebrow self-start hover:text-text">Lore</Link>
          <h1 className="text-2xl font-semibold tracking-tight">Import notes into {world.name}</h1>
          <p className="text-sm text-muted">Obsidian vaults, Markdown folders, Google Docs and OneNote. Your files are read in this browser; only the notes you import are saved.</p>
        </div>
        <LiveImportNotes worldId={worldId} existing={index.map((e) => ({ id: e.id, name: e.name, aliases: e.aliases }))} />
      </main>
    </>
  );
}
