import { BackLink } from "@/components/ui/back-link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { entityIndex, getEntity } from "@/features/lore/data";
import { draftRest } from "@/features/create/draft";
import { addFlowData } from "@/features/create/data";
import { EntityForm } from "@/features/lore/entity-form";
import { getWorld } from "@/features/worlds/data";
import { pageTitle } from "@/lib/site";
import { backPath } from "@/lib/back-path";

export const metadata: Metadata = { title: pageTitle("Edit wiki entry") };

type Props = PageProps<"/w/[worldId]/lore/[entityId]/edit">;

export default function EditEntityPage(props: Props) {
  return (
    <EditEntity {...props} />
  );
}

async function EditEntity({ params, searchParams }: Props) {
  const { worldId, entityId } = await params;
  const sp = await searchParams;
  const draft = sp.draft === "ai";
  // Review #542: from Mysteries (and other story pages), Save and Cancel go back there.
  const back = backPath(worldId, sp.back);
  const [data, index, world, extra] = await Promise.all([getEntity(entityId), entityIndex(worldId), getWorld(worldId), addFlowData(worldId)]);
  if (!data || !world || data.entity.world_id !== worldId) notFound();
  const e = data.entity;
  const fields = { ...((e.fields ?? {}) as Record<string, string>), ...(data.dm.fields ?? {}) };
  const md = data.open.md ?? "";
  // "Draft the rest with AI" from the guided add flow: fill only what's empty; nothing is saved until Save.
  const ai = draft ? await draftRest({ worldId, campaignId: e.campaign_id, type: e.type, name: e.name, summary: e.summary, fields, hasNotes: Boolean(md.replace(/^Connected to .*$/m, "").trim()) }) : null;
  const drafted = ai?.ok ? Object.keys(ai.fields) : [];
  const notes = ai?.ok && ai.notes ? [md, ai.notes].filter(Boolean).join("\n\n") : md;
  // What only the DM should see (why it matters, the real truth, what's next) goes in DM notes, never the open page.
  const dmNotes = ai?.ok && ai.dmNotes ? [data.dm.md ?? "", ai.dmNotes].filter(Boolean).join("\n\n") : (data.dm.md ?? "");
  return (
    <>
      <main className="flex w-full max-w-3xl flex-col gap-4 px-4 sm:px-8 py-6">
        <BackLink href={back ?? `/w/${worldId}/lore/${e.id}`} label={back ? "Back" : e.name} />
        <h1 className="text-2xl font-semibold tracking-tight">{draft ? `Finish ${e.name}` : `Edit ${e.name}`}</h1>
        {ai && (
          <p role="status" className={`rounded-lg border px-4 py-3 text-sm ${ai.ok ? "border-accent bg-accent-soft" : "border-border bg-surface-2"}`}>
            {ai.ok
              ? drafted.length || ai.notes || ai.dmNotes
                ? `AI drafted ${drafted.length} field${drafted.length === 1 ? "" : "s"}${ai.notes || ai.dmNotes ? " and the notes" : ""}. Change anything you like. Nothing is kept until you press Save.${e.type === "pc" ? " The player's name, goals, flaw, ties and bonds are left for your player to fill in." : ""}`
                : "Everything was already filled in, so AI had nothing to add."
              : `AI couldn't draft this: ${ai.error} Fill it in yourself below.`}
          </p>
        )}
        <EntityForm
          cultures={extra.cultures}
          worldId={worldId}
          campaigns={world.campaigns.filter((c) => !c.archived_at)}
          index={index}
          cancelHref={back ?? `/w/${worldId}/lore/${entityId}`}
          back={back ?? undefined}
          entity={{
            id: e.id,
            type: e.type,
            name: e.name,
            summary: e.summary,
            status: e.status,
            aliases: e.aliases,
            tags: e.tags,
            parent_id: e.parent_id,
            campaign_id: e.campaign_id,
            visibility: e.visibility,
            md: notes,
            dmMd: dmNotes,
            fields: { ...fields, ...(ai?.ok ? ai.fields : {}) },
          }}
        />
      </main>
    </>
  );
}
