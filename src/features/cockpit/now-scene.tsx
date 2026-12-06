"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import { button, buttonQuiet } from "@/components/ui/styles";
import type { makeResolver } from "@/features/lore/resolver";
import { setSceneStatus } from "@/features/scenes/actions";
import type { SceneRow } from "@/features/scenes/scene";
import type { Prep } from "@/features/sessions/prep";
import { Markdown } from "@/lib/markdown";
import { announceScene, nowAndNext, SCENE_EVENT, type NowItem, type SceneEvent } from "./now";

const KIND_LABEL: Record<string, string> = { combat: "Combat", social: "Social", exploration: "Exploration", puzzle: "Puzzle", travel: "Travel" };

/**
 * The scene in focus (Verdigris run, variant C): what is happening now, in big type,
 * with the next two lined up beside it. Ticking it off moves the next one in.
 */
export function NowScene({
  scenes: initial,
  prep,
  onPrep,
  worldId,
  campaignId,
  resolve,
  preview,
  onFight,
  onOpen,
}: {
  scenes: SceneRow[];
  prep: Prep;
  onPrep: (p: Prep) => void;
  worldId: string;
  campaignId: string;
  resolve: ReturnType<typeof makeResolver>;
  preview?: boolean;
  onFight: () => void;
  onOpen: () => void;
}) {
  const [scenes, setScenes] = useState(initial);
  // A refresh (e.g. after the Run viewer closes) brings new server rows: take them.
  const [seen, setSeen] = useState(initial);
  if (initial !== seen) {
    setSeen(initial);
    setScenes(initial);
  }
  const [msg, setMsg] = useState("");
  const [, start] = useTransition();
  useEffect(() => {
    const on = (e: Event) => {
      const { id, status } = (e as CustomEvent<SceneEvent>).detail;
      setScenes((list) => list.map((s) => (s.id === id ? { ...s, status } : s)));
    };
    window.addEventListener(SCENE_EVENT, on);
    return () => window.removeEventListener(SCENE_EVENT, on);
  }, []);
  const { now, next } = useMemo(() => nowAndNext(scenes, prep), [scenes, prep]);

  const finish = (item: NowItem, status: "played" | "skipped") => {
    setMsg("");
    if (item.kind === "prep") {
      const p = structuredClone(prep);
      p.sections[item.section].items[item.item].done = true;
      onPrep(p);
      return;
    }
    setScenes((list) => list.map((s) => (s.id === item.id ? { ...s, status } : s)));
    announceScene({ id: item.id, status });
    if (!preview)
      start(async () => {
        try {
          await setSceneStatus({ worldId, campaignId, id: item.id, status });
        } catch (e) {
          setMsg(e instanceof Error ? e.message : "Couldn't update the scene");
        }
      });
  };

  const scene = now?.kind === "scene" ? now.scene : null;
  const kind = scene?.fields.kind;
  return (
    <div className="grid gap-3 xl:grid-cols-[minmax(0,1fr)_17rem]">
      <section aria-label="Now" className="flex flex-col gap-2 rounded-xl border border-accent/25 bg-accent-soft p-4 sm:p-5">
        <p className="flex items-center gap-2 text-xs font-semibold text-accent">
          Now
          {kind && <span className="rounded-full bg-surface/70 px-2 py-0.5 font-medium text-text">{KIND_LABEL[kind] ?? kind}</span>}
          {scene?.status === "maybe" && <span className="font-normal text-muted italic">might not happen</span>}
        </p>
        {now ? (
          <>
            {scene ? (
              <h2 className="text-2xl leading-tight font-semibold text-balance sm:text-3xl">{scene.name}</h2>
            ) : (
              <div role="heading" aria-level={2} className="text-2xl leading-tight font-semibold text-balance sm:text-3xl">
                <Markdown text={now.kind === "prep" ? now.text : ""} resolve={resolve} />
              </div>
            )}
            {scene && (scene.fields.goal || scene.summary) && <p className="max-w-prose text-base text-muted">{scene.fields.goal || scene.summary}</p>}
            {scene?.fields.read_aloud && (
              <blockquote className="max-w-prose border-l-2 border-accent/50 pl-3 text-base leading-relaxed italic">
                <Markdown text={scene.fields.read_aloud} resolve={resolve} />
              </blockquote>
            )}
            <div className="flex flex-wrap gap-2 pt-1">
              {kind === "combat" && (
                <button type="button" className={button} onClick={onFight}>
                  Start fight
                </button>
              )}
              <button type="button" className={kind === "combat" ? buttonQuiet : button} onClick={() => finish(now, "played")}>
                {next.length ? "Done, next scene" : "Done"}
              </button>
              {scene && (
                <>
                  <button type="button" className={buttonQuiet} onClick={() => finish(now, "skipped")}>
                    Skip
                  </button>
                  <button type="button" className={buttonQuiet} onClick={onOpen}>
                    Lines and outcomes
                  </button>
                </>
              )}
            </div>
          </>
        ) : (
          <>
            <h2 className="text-2xl font-semibold">No scene lined up</h2>
            <p className="text-sm text-muted">Add scenes to this campaign, or potential scenes to the agenda, and the next one shows here.</p>
          </>
        )}
        {msg && (
          <p role="alert" className="text-sm text-bad">
            {msg}
          </p>
        )}
      </section>
      <section aria-label="Up next" className="flex flex-col gap-1 rounded-xl border border-border bg-surface p-4">
        <h2 className="text-sm font-semibold">Up next</h2>
        {next.length === 0 && <p className="text-sm text-muted">Nothing after this one.</p>}
        <ol className="flex flex-col divide-y divide-border">
          {next.map((n) => (
            <li key={n.id} className="py-2 text-sm">
              {n.kind === "scene" ? (
                <>
                  <span className="font-medium">{n.scene.name}</span>
                  {n.scene.fields.kind && <span className="text-muted"> · {KIND_LABEL[n.scene.fields.kind] ?? n.scene.fields.kind}</span>}
                </>
              ) : (
                <Markdown text={n.text} resolve={resolve} className="inline" />
              )}
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}
