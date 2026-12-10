"use client";

import { useState, useTransition } from "react";
import { button, buttonQuiet, input, select, textarea } from "@/components/ui/styles";
import { AutoBox, PencilIcon } from "@/features/ai/field-ai";
import { Tabs } from "@/components/ui/tabs";
import { BlockFlow } from "@/features/blocks/block-flow";
import { BLOCK_JOBS, blockType, blockVariant, type BlockCard, type PrepBlock } from "@/features/blocks/catalog";
import { TypeBadge } from "@/features/blocks/blocks-shelf";
import { QuillIcon } from "@/features/create/rollers";
import { ideasForTonight, saveBlockIdea, type BlockIdeaInput, type BlockIdeaResult } from "./block-ai";
import type { BlockIdea } from "./block-idea";
import type { AiCtx } from "./prep-plan";

export type BlockIdeaApi = {
  ideas: (i: BlockIdeaInput) => Promise<BlockIdeaResult>;
  save: (r: { worldId: string; job: string; idea: BlockIdea }) => Promise<{ ok: true; id: string; name: string } | { ok: false; error: string }>;
};
const real: BlockIdeaApi = { ideas: ideasForTonight, save: saveBlockIdea };

/**
 * "Add another block" (Carter's note #375): one clear button under tonight's list. It opens right
 * here, beside the campaign reference, with three ways in: the AI makes one, build it step by
 * step, or take one from the shelf.
 */
export function AddBlock({
  worldId,
  shelfHref,
  job,
  slotLabel,
  ai,
  api = real,
  preview = false,
  context,
  shelf,
  onAdded,
}: {
  worldId: string;
  shelfHref: string;
  /** The next open slot's job (or Obstacle for an extra block). */
  job: string;
  slotLabel: string;
  ai: AiCtx;
  api?: BlockIdeaApi;
  preview?: boolean;
  context: Omit<BlockIdeaInput, "worldId" | "campaignId" | "job" | "wish" | "previous">;
  shelf: React.ReactNode;
  onAdded: (b: PrepBlock) => void;
}) {
  const [open, setOpen] = useState(false);
  if (!open)
    return (
      <button type="button" onClick={() => setOpen(true)} className={`${buttonQuiet} w-full justify-start gap-2 border-dashed sm:min-h-11`}>
        <span aria-hidden="true" className="text-lg leading-none text-accent">
          +
        </span>
        Add another block
      </button>
    );
  // The block's saved answers come along, so Strong start and Develop show them at once.
  const added = (b: BlockCard, fields?: Record<string, string>) => {
    onAdded({ ...b, fields: fields ?? { block_type: b.type, variant: b.variant ?? "", job: b.job ?? "" } });
    setOpen(false);
  };
  const tabs = [
    ...(ai ? [{ key: "ai", label: "Ask AI", content: <IdeasTab worldId={worldId} campaignId={ai.campaignId} job={job} api={api} context={context} onAdded={added} /> }] : []),
    { key: "build", label: "Build it", content: <BlockFlow worldId={worldId} shelfHref={shelfHref} start={{ job }} preview={preview} onSaved={added} onCancel={() => setOpen(false)} /> },
    { key: "shelf", label: "From shelf", content: shelf },
  ];
  return (
    <section aria-label="Add a block" className="flex flex-col gap-2 rounded-lg border border-accent/40 bg-surface p-3">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h4 className="text-sm font-semibold">Add a block</h4>
          <p className="text-xs text-muted">
            For {slotLabel}. <span className="hidden lg:inline">Your campaign notes stay in view beside this.</span>
            <span className="lg:hidden">Your campaign notes are under Reference.</span>
          </p>
        </div>
        <button type="button" onClick={() => setOpen(false)} aria-label="Close Add a block" className="grid size-9 shrink-0 place-items-center rounded-md text-muted hover:bg-surface-2">
          ✕
        </button>
      </div>
      <Tabs label="How to add it" tabs={tabs} />
    </section>
  );
}

/** The AI pitches three blocks for the slot; Use this one saves it to the shelf and adds it tonight. */
function IdeasTab({ worldId, campaignId, job: slotJob, api, context, onAdded }: { worldId: string; campaignId: string; job: string; api: BlockIdeaApi; context: AddContext; onAdded: (b: BlockCard) => void }) {
  const [job, setJob] = useState(slotJob);
  const [wish, setWish] = useState("");
  const [ideas, setIdeas] = useState<BlockIdea[]>([]);
  const [seen, setSeen] = useState<string[]>([]);
  const [error, setError] = useState("");
  const [busy, start] = useTransition();
  const [saving, setSaving] = useState("");
  // Card #426: any pitch can be changed before it's used. Keyed by the AI's name for the idea.
  const [edits, setEdits] = useState<Record<string, { name: string; summary: string }>>({});
  const pitch = () =>
    start(async () => {
      setError("");
      const r = await api.ideas({ worldId, campaignId, job, wish, previous: seen.slice(-9), ...context }).catch(() => ({ ok: false as const, error: "Couldn't reach the AI. Try again." }));
      if (!r.ok) return setError(r.error);
      setIdeas(r.ideas);
      setEdits({});
      setSeen((s) => [...s, ...r.ideas.map((i) => i.name)]);
    });
  const use = async (pitched: BlockIdea) => {
    const e = edits[pitched.name];
    const idea = e ? { ...pitched, name: e.name.trim() || pitched.name, summary: e.summary.trim() || pitched.summary } : pitched;
    setSaving(pitched.name);
    setError("");
    const r = await api.save({ worldId, job, idea }).catch(() => ({ ok: false as const, error: "Couldn't save that block." }));
    setSaving("");
    if (!r.ok) return setError(r.error);
    onAdded({ id: r.id, name: r.name, summary: idea.summary, type: idea.type, variant: idea.variant, job, source: "world" });
  };
  return (
    <div className="flex flex-col gap-3">
      <div className="grid gap-2 sm:grid-cols-[11rem_minmax(0,1fr)]">
        <label className="flex flex-col gap-1 text-xs font-medium text-muted">
          Its job
          <select value={job} onChange={(e) => setJob(e.target.value)} aria-label="Its job" className={select}>
            {BLOCK_JOBS.map((j) => (
              <option key={j.key} value={j.key}>
                {j.label}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-xs font-medium text-muted">
          Anything it should have? (optional)
          <textarea value={wish} onChange={(e) => setWish(e.target.value.slice(0, 400))} rows={1} placeholder="A chase on the rooftops, Pell's sister…" aria-label="Anything it should have" className={`${textarea} sm:text-sm`} />
        </label>
      </div>
      <div>
        <button type="button" onClick={pitch} disabled={busy} className={`${button} gap-2`}>
          <QuillIcon />
          {busy ? "Thinking…" : ideas.length ? "3 more" : "Pitch 3 blocks"}
        </button>
      </div>
      {error && (
        <p role="alert" className="text-sm text-bad">
          {error}
        </p>
      )}
      {ideas.length > 0 && (
        <ul aria-label="Block ideas" className="flex flex-col gap-2">
          {ideas.map((idea) => (
            <li key={idea.name} aria-label={idea.name} className="flex flex-col gap-1.5 rounded-lg border border-border p-3">
              <div className="flex items-start gap-3">
                <TypeBadge type={idea.type} />
                <div className="min-w-0 flex-1">
                  {edits[idea.name] ? (
                    <input value={edits[idea.name].name} onChange={(e) => setEdits((x) => ({ ...x, [idea.name]: { ...x[idea.name], name: e.target.value.slice(0, 200) } }))} aria-label={`Name of ${idea.name}`} className={`${input} sm:text-sm font-semibold`} />
                  ) : (
                    <p className="text-sm font-semibold">{idea.name}</p>
                  )}
                  <p className="text-xs text-muted">{[blockType(idea.type)?.label, blockVariant(idea.type, idea.variant)?.label, BLOCK_JOBS.find((j) => j.key === job)?.label].filter(Boolean).join(" · ")}</p>
                </div>
              </div>
              {edits[idea.name] ? (
                <AutoBox value={edits[idea.name].summary} onChange={(v) => setEdits((x) => ({ ...x, [idea.name]: { ...x[idea.name], summary: v } }))} label={`What happens in ${idea.name}`} />
              ) : (
                <p className="text-sm">{idea.summary}</p>
              )}
              {idea.why && <p className="text-xs text-muted">Fits because: {idea.why}</p>}
              <div className="flex flex-wrap gap-1">
                <button type="button" onClick={() => use(idea)} disabled={!!saving} aria-label={`Use ${idea.name}`} className={buttonQuiet}>
                  {saving === idea.name ? "Adding…" : "Use this one"}
                </button>
                {edits[idea.name] ? (
                  <button type="button" onClick={() => setEdits((x) => Object.fromEntries(Object.entries(x).filter(([k]) => k !== idea.name)))} className="min-h-9 rounded-md px-2 text-xs text-muted hover:bg-surface-2">
                    Undo edits
                  </button>
                ) : (
                  <button type="button" onClick={() => setEdits((x) => ({ ...x, [idea.name]: { name: idea.name, summary: idea.summary } }))} aria-label={`Edit ${idea.name} before using it`} className="inline-flex min-h-9 items-center gap-1 rounded-md px-2 text-xs font-medium text-muted hover:bg-surface-2 hover:text-accent">
                    <PencilIcon /> Edit
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

type AddContext = Omit<BlockIdeaInput, "worldId" | "campaignId" | "job" | "wish" | "previous">;
