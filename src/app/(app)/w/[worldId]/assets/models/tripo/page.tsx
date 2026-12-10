import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BackLink } from "@/components/ui/back-link";
import { tripoAccount, worldTries } from "@/features/models3d/tripo/data";
import { TripoLog } from "@/features/models3d/tripo-log";
import { getWorld } from "@/features/worlds/data";
import { pageTitle } from "@/lib/site";

export const metadata: Metadata = { title: pageTitle("3D model log") };

type Props = PageProps<"/w/[worldId]/assets/models/tripo">;

export default function TripoLogPage(props: Props) {
  return (
    <Log {...props} />
  );
}

async function Log({ params }: Props) {
  const { worldId } = await params;
  const world = await getWorld(worldId);
  if (!world) notFound();
  const [account, all] = await Promise.all([tripoAccount(), worldTries(worldId)]);
  // Pictures have their own log on Assets → AI pictures.
  const tries = all.filter((t) => t.preset !== "picture");
  return (
    <main className="flex w-full max-w-5xl flex-col gap-4 px-4 sm:px-8 py-4 sm:py-6">
      <BackLink href={`/w/${worldId}/assets/models`} label="3D models" />
      <TripoLog worldId={worldId} account={account} tries={tries} />
    </main>
  );
}
