import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/ui/page-skeleton";
import { featureReady } from "@/features/ai/client";
import { entityIndex, listEntities } from "@/features/lore/data";
import { RULE_TYPE } from "@/features/worldbuilding/buddy";
import { BuddyFlow, type BuddyStartParams } from "@/features/worldbuilding/buddy-flow";
import { getWorld } from "@/features/worlds/data";
import { pageTitle } from "@/lib/site";

export const metadata: Metadata = { title: pageTitle("Worldbuild buddy") };

type Props = PageProps<"/w/[worldId]/build/idea">;

export default function BuddyPage(props: Props) {
  return (
    <Suspense fallback={<PageSkeleton label="Loading…" />}>
      <Loader {...props} />
    </Suspense>
  );
}

const str = (v: unknown) => (typeof v === "string" && v ? v : undefined);

/** Worldbuild buddy: one new idea, or free writing sorted into entries, then a canon check. */
async function Loader({ params, searchParams }: Props) {
  const [{ worldId }, sp] = await Promise.all([params, searchParams]);
  const world = await getWorld(worldId);
  if (!world) notFound();
  const [index, rules, ai] = await Promise.all([entityIndex(worldId), listEntities(worldId, { type: RULE_TYPE }), featureReady("worldbuild")]);
  const start: BuddyStartParams = { type: str(sp.type), prompt: str(sp.prompt)?.slice(0, 500), about: str(sp.about), mode: sp.mode === "write" ? "write" : "type" };
  return (
    <main className="mx-auto flex w-full max-w-4xl flex-col gap-4 px-4 py-6">
      <BuddyFlow
        worldId={worldId}
        base={`/w/${worldId}/build`}
        worldBase={`/w/${worldId}`}
        index={index.filter((e) => e.type !== "inbox")}
        rules={rules.map((r) => ({ id: r.id, name: r.name, summary: r.summary, status: r.status, fields: (r.fields ?? {}) as Record<string, string> }))}
        start={start}
        ai={ai}
      />
    </main>
  );
}
