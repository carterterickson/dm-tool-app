import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { entityIndex } from "@/features/lore/data";
import { LiveImportNotes } from "@/features/vault/live";
import { getWorld } from "@/features/worlds/data";
import { pageTitle } from "@/lib/site";

export const metadata: Metadata = { title: pageTitle("Import notes") };

type Props = PageProps<"/w/[worldId]/import">;

export default function ImportPage(props: Props) {
  return (
    <ImportBody {...props} />
  );
}

async function ImportBody({ params }: Props) {
  const { worldId } = await params;
  const [world, index] = await Promise.all([getWorld(worldId), entityIndex(worldId)]);
  if (!world) notFound();
  return (
    <>
      <main className="flex w-full max-w-3xl flex-col gap-4 px-4 sm:px-8 py-6">
        <LiveImportNotes worldId={worldId} existing={index.map((e) => ({ id: e.id, name: e.name, aliases: e.aliases }))} />
      </main>
    </>
  );
}
