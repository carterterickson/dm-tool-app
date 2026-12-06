"use client";

import { useState, useTransition } from "react";
import { input } from "@/components/ui/styles";
import { sceneIdeas, type SceneIdeasResult } from "@/features/ai/scene-ideas";
import type { SceneDraft } from "./scene-ideas";

/**
 * "Suggest scenes" on the New scene form (Carter, Dec 2 review #108): three AI ideas grounded in
 * the campaign's notes. "Use this" fills the form below; the DM edits and saves as usual.
 */
export function SceneIdeasPanel({
  worldId,
  campaignId,
  ready,
  why,
  onUse,
  ask = sceneIdeas,
}: {
  worldId: string;
  campaignId?: string;
  ready: boolean;
  why?: string;
  onUse: (d: SceneDraft) => void;
  ask?: (p: { worldId: string; campaignId?: string; prompt: string }) => Promise<SceneIdeasResult>;
}) {
  const [prompt, setPrompt] = useState("");
  const [ideas, setIdeas] = useState<SceneDraft[]>([]);
  const [used, setUsed] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [busy, start] = useTransition();

  const go = () =>
    start(async () => {
      setError("");
      const r = await ask({ worldId, campaignId, prompt });
      if (r.ok) {
        setIdeas(r.ideas);
        setUsed(null);
      } else setError(r.error);
    });

  return (
    <section aria-labelledby="scene-ideas-h" className="flex flex-col gap-3 rounded-xl border border-border bg-surface p-4">
      <div>
        <h2 id="scene-ideas-h" className="font-semibold">
          Need an idea?
        </h2>
        <p className="text-sm text-muted">AI suggests three scenes from your campaign&apos;s threads, secrets and NPCs. Pick one to fill in the form, then edit it.</p>
      </div>
      {ready ? (
        <form
          className="flex flex-col gap-2 sm:flex-row"
          onSubmit={(e) => {
            e.preventDefault();
            go();
          }}
        >
          <label htmlFor="scene-ideas-prompt" className="sr-only">
            What should the scene be about? (optional)
          </label>
          <input
            id="scene-ideas-prompt"
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            maxLength={500}
            placeholder="Optional: a tense meeting at the docks, a chase, …"
            className={`${input} flex-1`}
          />
          <button disabled={busy} className="min-h-10 shrink-0 rounded-md bg-accent px-4 text-sm font-semibold text-accent-text hover:opacity-90 disabled:opacity-60">
            {busy ? "Thinking…" : ideas.length ? "Suggest again" : "Suggest scenes"}
          </button>
        </form>
      ) : (
        <p className="text-sm text-muted">{why ?? "AI isn't available."}</p>
      )}
      {error && (
        <p role="alert" className="text-sm text-bad">
          {error}
        </p>
      )}
      {ideas.length > 0 && (
        <ul aria-label="Scene ideas" className="grid gap-2 lg:grid-cols-3">
          {ideas.map((d, i) => (
            <li key={i} className={`flex flex-col gap-1.5 rounded-lg border p-3 ${used === i ? "border-accent bg-accent-soft" : "border-border bg-bg"}`}>
              <p className="text-sm font-semibold">{d.name}</p>
              {d.fields.kind && <p className="text-xs capitalize text-muted">{d.fields.kind}</p>}
              <p className="text-sm">{d.summary}</p>
              <button
                type="button"
                onClick={() => {
                  setUsed(i);
                  onUse(d);
                }}
                className="mt-auto min-h-9 self-start rounded-md border border-border px-3 text-sm font-medium hover:bg-surface-2"
              >
                {used === i ? "In the form" : "Use this"}
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
