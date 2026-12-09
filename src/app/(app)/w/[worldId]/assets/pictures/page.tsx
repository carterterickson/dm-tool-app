import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/ui/page-skeleton";
import { AssetTabs } from "@/features/models3d/asset-tabs";
import { EntryPicker } from "@/features/models3d/entry-picker";
import { entryGroups } from "@/features/models3d/groups";
import { entityIndex } from "@/features/lore/data";
import { PictureLog } from "@/features/models3d/picture-log";
import { tripoAccount, worldPictureTries } from "@/features/models3d/tripo/data";
import { getWorld } from "@/features/worlds/data";
import { pageTitle } from "@/lib/site";

export const metadata: Metadata = { title: pageTitle("AI pictures") };

type Props = PageProps<"/w/[worldId]/assets/pictures">;

export default function PicturesPage(props: Props) {
  return (
    <Suspense fallback={<PageSkeleton label="Loading AI pictures…" />}>
      <Pictures {...props} />
    </Suspense>
  );
}

async function Pictures({ params }: Props) {
  const { worldId } = await params;
  const world = await getWorld(worldId);
  if (!world) notFound();
  const [account, tries, index] = await Promise.all([tripoAccount(), worldPictureTries(worldId).catch(() => []), entityIndex(worldId)]);
  return (
    <>
      <AssetTabs worldId={worldId} active="pictures" />
      <main className="mx-auto flex w-full max-w-4xl flex-col gap-4 p-4 sm:p-6">
        <PictureLog worldId={worldId} account={account} tries={tries}>
          <EntryPicker groups={entryGroups(index)} href={`/w/${worldId}/assets/models/new?entity={id}&medium=picture`} label="Ask for a picture of" />
        </PictureLog>
      </main>
    </>
  );
}
