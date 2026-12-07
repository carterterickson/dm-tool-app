import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/ui/page-skeleton";
import { BlockFlow } from "@/features/blocks/block-flow";
import { startFromStarter } from "@/features/blocks/start";
import { startFromIdea } from "@/features/blocks/start-idea";
import { getWorld } from "@/features/worlds/data";
import { pageTitle } from "@/lib/site";

export const metadata: Metadata = { title: pageTitle("New block") };

type Props = PageProps<"/w/[worldId]/blocks/new">;

export default function NewBlockPage(props: Props) {
  return (
    <Suspense fallback={<PageSkeleton label="Loading…" />}>
      <Loader {...props} />
    </Suspense>
  );
}

async function Loader({ params, searchParams }: Props) {
  const [{ worldId }, sp] = await Promise.all([params, searchParams]);
  const world = await getWorld(worldId);
  if (!world) notFound();
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-col gap-4 px-4 py-6">
      <BlockFlow
        key={typeof sp.starter === "string" ? sp.starter : typeof sp.idea === "string" ? `idea-${sp.idea}` : "new"}
        worldId={worldId}
        shelfHref={`/w/${worldId}/blocks`}
        start={startFromStarter(sp.starter) ?? (await startFromIdea(worldId, sp.idea))}
      />
    </main>
  );
}
