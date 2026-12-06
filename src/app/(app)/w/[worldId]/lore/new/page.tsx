import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { GuidedCreate } from "@/features/create/guided-create";
import { addFlowData } from "@/features/create/data";
import { idList } from "@/features/create/plan";
import { entityIndex } from "@/features/lore/data";
import { featureReady } from "@/features/ai/client";
import { NewEntry } from "@/features/lore/new-entry";
import { getWorld } from "@/features/worlds/data";
import { pageTitle } from "@/lib/site";
import { PageSkeleton } from "@/components/ui/page-skeleton";

export const metadata: Metadata = { title: pageTitle("Add") };

type Props = PageProps<"/w/[worldId]/lore/new">;

export default function NewEntityPage(props: Props) {
  return (
    <Suspense fallback={<PageSkeleton label="Loading…" />}>
      <NewEntity {...props} />
    </Suspense>
  );
}

const str = (v: unknown) => (typeof v === "string" ? v : undefined);

/**
 * Add anything (guided flow): picker A, then name, quick picks, one line, review.
 * `?full=1` keeps the old all-fields form for when the DM wants to type a lot.
 * Other threads link here with type, name, summary, links (ids), from (inbox idea) and session.
 */
async function NewEntity({ params, searchParams }: Props) {
  const { worldId } = await params;
  const sp = await searchParams;
  const world = await getWorld(worldId);
  if (!world) notFound();
  const type = str(sp.type);
  const [index, ai, extra] = await Promise.all([entityIndex(worldId), featureReady("brainstorm"), addFlowData(worldId)]);
  const campaigns = world.campaigns.filter((c) => !c.archived_at);
  const uuid = (v: unknown) => idList(str(v), 1)[0];
  const campaign = campaigns.find((c) => c.id === str(sp.campaign))?.id ?? campaigns[0]?.id;
  if (str(sp.full) === "1") {
    return (
      <main className="mx-auto flex w-full max-w-3xl flex-col gap-4 px-4 py-6">
        <h1 className="text-2xl font-semibold tracking-tight">{type === "scene" ? "New scene" : "New entry"}</h1>
        <NewEntry cultures={extra.cultures} ai={type === "scene" ? ai : undefined} worldId={worldId} defaultType={type} defaultName={str(sp.name)} defaultCampaignId={campaign} campaigns={campaigns} index={index} cancelHref={`/w/${worldId}/lore`} />
      </main>
    );
  }
  return (
    <main className="mx-auto flex w-full max-w-4xl flex-col gap-4 px-4 py-6">
      {/* Keyed by the link so picking another type from the + menu starts fresh. */}
      <GuidedCreate
        key={["type", "name", "summary", "links", "from", "session", "campaign"].map((k) => str(sp[k]) ?? "").join("|")}
        worldId={worldId}
        type={type}
        campaigns={campaigns.map((c) => ({ id: c.id, name: c.name }))}
        defaultCampaignId={campaign}
        index={index}
        aiReady={ai.ready}
        cultures={extra.cultures}
        known={extra.known}
        defaults={{ name: str(sp.name)?.slice(0, 200), summary: str(sp.summary)?.slice(0, 500), links: idList(str(sp.links)), from: uuid(sp.from), session: uuid(sp.session) }}
      />
    </main>
  );
}
