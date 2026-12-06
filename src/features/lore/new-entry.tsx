"use client";

import { useState, type ComponentProps } from "react";
import { SceneIdeasPanel } from "@/features/scenes/scene-ideas-panel";
import type { SceneDraft } from "@/features/scenes/scene-ideas";
import { EntityForm } from "./entity-form";

/** The New entry form; New scene also offers AI scene ideas that fill it in. */
export function NewEntry({
  ai,
  ask,
  ...form
}: ComponentProps<typeof EntityForm> & { ai?: { ready: boolean; why?: string }; ask?: ComponentProps<typeof SceneIdeasPanel>["ask"] }) {
  const [draft, setDraft] = useState<{ n: number; d: SceneDraft } | null>(null);
  const scene = form.defaultType === "scene";
  return (
    <>
      {scene && ai && (
        <SceneIdeasPanel worldId={form.worldId} campaignId={form.defaultCampaignId} ready={ai.ready} why={ai.why} ask={ask} onUse={(d) => setDraft((o) => ({ n: (o?.n ?? 0) + 1, d }))} />
      )}
      {/* A picked idea remounts the form with its values. */}
      <EntityForm key={draft?.n ?? 0} {...form} draft={draft?.d} />
    </>
  );
}
