import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ExportPanel } from "@/features/export/export-panel";
import { getWorld } from "@/features/worlds/data";
import { pageTitle } from "@/lib/site";

export const metadata: Metadata = { title: pageTitle("Export") };

type Props = PageProps<"/w/[worldId]/export">;

export default function Page(props: Props) {
  return (
    <Export {...props} />
  );
}

async function Export({ params }: Props) {
  const { worldId } = await params;
  const world = await getWorld(worldId);
  if (!world) notFound();
  return (
    <>
      <ExportPanel worldId={worldId} worldName={world.name} />
    </>
  );
}
