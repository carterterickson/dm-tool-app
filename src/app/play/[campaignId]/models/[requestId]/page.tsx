import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { typeDef } from "@/features/lore/registry";
import { kindLabel } from "@/features/models3d/catalog";
import { briefText, myModelRequest, playerModel } from "@/features/models3d/data";
import { ModelCard } from "@/features/models3d/model-card";
import { entryContext } from "@/features/models3d/prefill";
import { StatusChip } from "@/features/models3d/queue";
import { RequestFlow } from "@/features/models3d/request-flow";
import { loadPlay } from "@/features/players/load";
import { PlayerShell } from "@/features/players/player-shell";
import { pageTitle } from "@/lib/site";
import { PageSkeleton } from "@/components/ui/page-skeleton";

export const metadata: Metadata = { title: pageTitle("3D model request") };

type Props = PageProps<"/play/[campaignId]/models/[requestId]">;

export default function Page(props: Props) {
  return (
    <Suspense fallback={<PageSkeleton label="Loading…" />}>
      <Request {...props} />
    </Suspense>
  );
}

async function Request({ params }: Props) {
  const { campaignId, requestId } = await params;
  const { campaign, rows } = await loadPlay(campaignId);
  const req = await myModelRequest(requestId);
  if (!req || req.campaign_id !== campaignId) notFound();
  const row = rows.find((r) => r.id === req.entity_id);
  const fields = (row?.fields && typeof row.fields === "object" && !Array.isArray(row.fields) ? row.fields : {}) as Record<string, unknown>;
  const editable = req.status === "waiting" || req.status === "changes";
  const model = req.status === "done" && req.entity_id ? await playerModel(campaignId, req.entity_id) : null;
  return (
    <PlayerShell campaign={campaign} tab="models">
      <header className="flex flex-wrap items-center gap-2">
        <h1 className="text-2xl font-semibold tracking-tight">{req.name}</h1>
        <StatusChip status={req.status} />
      </header>
      {req.dm_note && <p className="rounded-lg border border-border bg-surface p-3 text-sm">Your DM: {req.dm_note}</p>}
      {model && <ModelCard name={req.name} modelUrl={model.modelUrl} renderUrl={model.renderUrl} />}
      {editable && row ? (
        <RequestFlow
          mode="player"
          worldId={campaign.worldId}
          campaignId={campaignId}
          worldName={campaign.worldName}
          entry={{ id: row.id, name: row.name, typeLabel: typeDef(row.type).label, pictureUrl: null, context: entryContext({ type: row.type, name: row.name, summary: row.summary, fields }) }}
          initial={{ id: req.id, kind: req.kind, answers: req.answers }}
          doneHref={`/play/${campaignId}/models/{id}`}
        />
      ) : (
        <section className="flex flex-col gap-2">
          <h2 className="text-base font-semibold">What you asked for</h2>
          <p className="text-sm text-muted">{kindLabel(req.kind)}</p>
          <pre className="overflow-auto rounded-lg border border-border bg-surface p-3 font-mono text-xs leading-relaxed whitespace-pre-wrap">
            {briefText({ req, entry: row ? { type: row.type, name: row.name, summary: row.summary ?? "", fields, picture: null } : null, forPlayer: true, worldName: campaign.worldName })}
          </pre>
        </section>
      )}
    </PlayerShell>
  );
}
