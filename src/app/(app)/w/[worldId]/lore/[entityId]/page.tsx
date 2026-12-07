import { BackLink } from "@/components/ui/back-link";
import { defaultShape } from "@/features/ai/config";
import { pictureAiReady, recentAiPictures } from "@/features/ai/picture-ai";
import { LoreAiPicture } from "@/features/ai/picture-ui";
import { typeDef } from "@/features/lore/registry";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { entriesById, entriesByName } from "@/features/compendium/data";
import { EMBED_KIND } from "@/features/compendium/entry";
import { BrainstormPanel } from "@/features/ai/brainstorm-panel";
import { featureReady } from "@/features/ai/client";
import { entityIndex, getEntity } from "@/features/lore/data";
import { extractEmbeds, extractLibMentions } from "@/lib/markdown";
import { EntityView } from "@/features/lore/entity-view";
import { libResolver, makeResolver } from "@/features/lore/resolver";
import { archiveEntity, linkAllMentions } from "@/features/lore/actions";
import { UnlinkedMentions } from "@/features/lore/unlinked-panel";
import { unlinkedMentions } from "@/features/lore/unlinked-data";
import { entityTimeline } from "@/features/history/entity-timeline";
import { EntityTimeline } from "@/features/history/entity-timeline-view";
import { entityTimelineData } from "@/features/history/timeline-data";
import { PlaceMaps } from "@/features/maps/place-maps";
import { PlaceParty } from "@/features/places/place-party";
import { pageTitle } from "@/lib/site";
import { entityPortrait } from "@/features/assets/data";
import { PageSkeleton } from "@/components/ui/page-skeleton";
import { getWorld } from "@/features/worlds/data";
import { playersKnow } from "@/features/wiki/data";
import { PlayersKnow } from "@/features/wiki/players-know";
import { EntityModel } from "@/features/models3d/entity-model";

export const metadata: Metadata = { title: pageTitle("Lore") };

type Props = PageProps<"/w/[worldId]/lore/[entityId]">;

export default function EntityPage(props: Props) {
  return (
    <Suspense fallback={<PageSkeleton label="Loading…" />}>
      <Entity {...props} />
    </Suspense>
  );
}

async function Entity({ params, searchParams }: Props) {
  const [{ worldId, entityId }, sp] = await Promise.all([params, searchParams]);
  const [data, index, tl, portrait, ai, pictures, world] = await Promise.all([getEntity(entityId), entityIndex(worldId), entityTimelineData(worldId, entityId), entityPortrait(entityId).catch(() => null), featureReady("brainstorm"), pictureAiReady(), getWorld(worldId)]);
  if (!data || data.entity.world_id !== worldId) notFound();
  // "Players know this" speaks for one campaign: ?campaign=, else the world's first live one (Stage 9).
  const live = (world?.campaigns ?? []).filter((c) => !c.archived_at && (!data.entity.campaign_id || c.id === data.entity.campaign_id));
  const shareWith = world && !["inbox", "block"].includes(data.entity.type) ? (live.find((c) => c.id === sp.campaign) ?? live[0]) : undefined;
  const known = shareWith ? await playersKnow(entityId, shareWith.id, data.entity.visibility) : false;
  // Saved AI pictures stay usable when no new ones can be made (daily limit, AI off).
  const savedPictures = !pictures.ready && (await recentAiPictures(worldId, 1)).length > 0;
  const fields = (data.entity.fields ?? {}) as Record<string, string>;
  // Library entries this page embeds or mentions (T-12.10). Every field's text counts too.
  const texts = [data.open.md ?? "", data.dm.md ?? "", ...Object.values(fields), ...Object.values(data.dm.fields ?? {})];
  const [entries, mentioned, unlinked] = await Promise.all([
    entriesByName([
      ...(data.entity.type === "creature" && fields.statblock ? [{ kind: "creature" as const, name: fields.statblock }] : []),
      ...texts.flatMap((t) => extractEmbeds(t).map((e) => ({ kind: EMBED_KIND[e.kind], name: e.name }))),
    ]),
    entriesById(texts.flatMap(extractLibMentions)),
    unlinkedMentions(worldId, { id: entityId, name: data.entity.name, aliases: data.entity.aliases }),
  ]);
  return (
    <>
      <main className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 py-6 xl:max-w-7xl">
        <BackLink href={`/w/${worldId}/lore?type=${data.entity.type}`} label={typeDef(data.entity.type).plural} className="-mb-3" />
        {shareWith && (
          <PlayersKnow
            worldId={worldId}
            entityId={entityId}
            campaign={{ id: shareWith.id, name: shareWith.name }}
            on={known}
            others={live.filter((c) => c.id !== shareWith.id).map((c) => ({ id: c.id, name: c.name, href: `/w/${worldId}/lore/${entityId}?campaign=${c.id}` }))}
          />
        )}
        <EntityView
          worldId={worldId}
          portrait={portrait}
          aiPicture={
            pictures.ready || savedPictures ? (
              <LoreAiPicture
                worldId={worldId}
                entityId={entityId}
                name={data.entity.name}
                defaultSubject={`${data.entity.name}, ${data.entity.summary?.trim() || typeDef(data.entity.type).label.toLowerCase()}`.slice(0, 300)}
                defaultShape={defaultShape(data.entity.type)}
                hasPicture={!!portrait}
                canMake={pictures.ready}
                why={pictures.ready ? "" : pictures.why}
              />
            ) : undefined
          }
          resolve={makeResolver(worldId, index)}
          entries={entries}
          resolveLib={libResolver([...mentioned.values()])}
          data={{ ...data, entity: { ...data.entity, fields: (data.entity.fields ?? {}) as Record<string, string> } }}
        />
        <Suspense fallback={null}>
          <EntityModel worldId={worldId} entityId={entityId} type={data.entity.type} name={data.entity.name} />
        </Suspense>
        {(data.entity.type === "location" || data.entity.type === "site") && (
          <Suspense fallback={null}>
            <PlaceParty worldId={worldId} placeId={entityId} />
            <PlaceMaps worldId={worldId} placeId={entityId} />
          </Suspense>
        )}
        {data.entity.type === "site" && (
          <Link href={`/w/${worldId}/sites/${entityId}`} className="self-start rounded-md border border-border bg-surface px-4 py-2 text-sm font-medium hover:bg-surface-2">
            Run this dungeon room by room →
          </Link>
        )}
        <UnlinkedMentions
          worldId={worldId}
          name={data.entity.name}
          rows={unlinked.map((r) => ({ id: r.id, name: r.name, type: r.type, dm: r.dm, hits: r.hits }))}
          linkAll={linkAllMentions.bind(null, { worldId, entityId })}
        />
        {ai.ready && (
          <details className="rounded-lg border border-border bg-surface p-4">
            <summary className="cursor-pointer font-semibold">Brainstorm with AI</summary>
            <div className="pt-3">
              <BrainstormPanel
                worldId={worldId}
                campaignId={data.entity.campaign_id ?? undefined}
                entity={{ id: entityId, name: data.entity.name }}
                defaultKind={data.entity.type === "faction" ? "motive" : data.entity.type === "location" ? "room" : "hook"}
                pcs={index.filter((e) => e.type === "pc").map((e) => e.name)}
                ready
              />
            </div>
          </details>
        )}
        <EntityTimeline worldId={worldId} entityId={entityId} name={data.entity.name} timeline={entityTimeline(tl.cal, entityId, tl)} />
        <div className="flex items-center gap-4 border-t border-border pt-4">
          {data.entity.type === "encounter" && data.entity.campaign_id && (
            <Link href={`/w/${worldId}/c/${data.entity.campaign_id}/encounters/${entityId}`} className="text-sm font-medium text-accent hover:underline">
              Open the encounter builder
            </Link>
          )}
          <Link href={`/w/${worldId}/lore/${entityId}/history`} className="text-sm text-muted hover:underline">
            History
          </Link>
          <form action={archiveEntity}>
            <input type="hidden" name="id" value={entityId} />
            <input type="hidden" name="worldId" value={worldId} />
            <input type="hidden" name="type" value={data.entity.type} />
            <button className="text-sm text-muted hover:underline">Archive</button>
          </form>
        </div>
      </main>
    </>
  );
}
