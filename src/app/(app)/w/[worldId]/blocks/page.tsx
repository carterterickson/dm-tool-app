import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/ui/page-skeleton";
import { BlocksShelf } from "@/features/blocks/blocks-shelf";
import { worldBlocks } from "@/features/blocks/data";
import { getWorld } from "@/features/worlds/data";
import { pageTitle } from "@/lib/site";

export const metadata: Metadata = { title: pageTitle("Blocks") };

type Props = PageProps<"/w/[worldId]/blocks">;

export default function BlocksPage(props: Props) {
  return (
    <Suspense fallback={<PageSkeleton label="Loading blocks…" />}>
      <Loader {...props} />
    </Suspense>
  );
}

const one = (v: string | string[] | undefined) => (typeof v === "string" ? v : undefined);

async function Loader({ params, searchParams }: Props) {
  const [{ worldId }, sp] = await Promise.all([params, searchParams]);
  const world = await getWorld(worldId);
  if (!world) notFound();
  const blocks = await worldBlocks(worldId, world.campaigns.filter((c) => !c.archived_at));
  return (
    <main className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-6">
      <BlocksShelf
        key={one(sp.saved) ?? ""}
        blocks={blocks}
        newHref={`/w/${worldId}/blocks/new`}
        initial={{ type: one(sp.type), job: one(sp.job), shelf: one(sp.shelf) }}
        saved={one(sp.saved)}
      />
    </main>
  );
}
