"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { buttonQuiet } from "@/components/ui/styles";
import type { SearchEntry } from "@/features/lore/search";
import { makeResolver } from "@/features/lore/resolver";
import { Markdown } from "@/lib/markdown";
import { announceScene, SCENE_EVENT, type SceneEvent } from "@/features/cockpit/now";
import { setSceneOrder, setSceneStatus } from "./actions";
import { moveScene, parseDialogue, parseOutcomes, sortScenes, type SceneRow } from "./scene";

const KIND_STYLE: Record<string, string> = {
  combat: "bg-foe/15 text-text",
  social: "bg-accent-soft text-accent",
  exploration: "bg-good/15 text-text",
  puzzle: "bg-warn/15 text-text",
  travel: "bg-surface-2 text-muted",
};

type Status = "ready" | "maybe" | "played" | "skipped";

/**
 * Prepared scenes as cards (F-04.04): goal, read-aloud text, NPC lines with branches and
 * possible outcomes. The order is a suggestion; move scenes up or down, mark one
 * "might not happen", or tick it off once played.
 */
export function SceneList({
  worldId,
  campaignId,
  scenes: initial,
  index,
  preview = false,
  compact = false,
}: {
  worldId: string;
  campaignId: string;
  scenes: SceneRow[];
  index: SearchEntry[];
  preview?: boolean;
  /** Cockpit: start collapsed except the first open scene. */
  compact?: boolean;
}) {
  const [scenes, setScenes] = useState(() => sortScenes(initial));
  // A refresh (e.g. after the Run viewer closes) brings new server rows: take them.
  const [seen, setSeen] = useState(initial);
  if (initial !== seen) {
    setSeen(initial);
    setScenes(sortScenes(initial));
  }
  const [msg, setMsg] = useState("");
  const [, start] = useTransition();
  const resolve = useMemo(() => makeResolver(worldId, index), [worldId, index]);
  // The cockpit's Now card marks scenes too; stay in step with it.
  useEffect(() => {
    const on = (e: Event) => {
      const { id, status } = (e as CustomEvent<SceneEvent>).detail;
      setScenes((list) => (list.some((s) => s.id === id && s.status !== status) ? sortScenes(list.map((s) => (s.id === id ? { ...s, status } : s))) : list));
    };
    window.addEventListener(SCENE_EVENT, on);
    return () => window.removeEventListener(SCENE_EVENT, on);
  }, []);
  const firstOpen = scenes.find((s) => s.status !== "played" && s.status !== "skipped")?.id;

  const move = (id: string, dir: -1 | 1) => {
    const order = moveScene(scenes, id, dir);
    setScenes((list) => sortScenes(list.map((s) => ({ ...s, fields: { ...s.fields, order: String(order.find((o) => o.id === s.id)?.order ?? s.fields.order ?? "") } }))));
    if (!preview)
      start(async () => {
        try {
          await setSceneOrder({ worldId, campaignId, order });
        } catch (e) {
          setMsg(e instanceof Error ? e.message : "Couldn't save the order");
        }
      });
  };
  const mark = (id: string, status: Status) => {
    setScenes((list) => sortScenes(list.map((s) => (s.id === id ? { ...s, status } : s))));
    announceScene({ id, status });
    if (!preview)
      start(async () => {
        try {
          await setSceneStatus({ worldId, campaignId, id, status });
        } catch (e) {
          setMsg(e instanceof Error ? e.message : "Couldn't update the scene");
        }
      });
  };

  return (
    <section aria-label="Scenes" className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <h2 className="eyebrow">Scenes</h2>
        <Link
          href={`/w/${worldId}/lore/new?type=scene&campaign=${campaignId}&full=1`}
          className="inline-flex min-h-9 items-center gap-1.5 rounded-md border border-border bg-surface px-3 text-sm font-medium hover:bg-surface-2"
        >
          <span aria-hidden="true" className="text-base leading-none text-accent">+</span>
          New scene
        </Link>
      </div>
      {scenes.length === 0 && <p className="text-sm text-muted">No scenes yet. A scene holds a goal, read-aloud text, NPC lines and what might happen.</p>}
      <ol className="flex flex-col gap-2">
        {scenes.map((s, i) => (
          <SceneCard
            key={s.id}
            s={s}
            worldId={worldId}
            resolve={resolve}
            open={!compact || s.id === firstOpen}
            first={i === 0}
            last={i === scenes.length - 1 || scenes[i + 1].status === "played" || scenes[i + 1].status === "skipped"}
            onMove={(d) => move(s.id, d)}
            onMark={(st) => mark(s.id, st)}
          />
        ))}
      </ol>
      {msg && (
        <p role="status" className="text-sm text-bad">
          {msg}
        </p>
      )}
    </section>
  );
}

function SceneCard({
  s,
  worldId,
  resolve,
  open,
  first,
  last,
  onMove,
  onMark,
}: {
  s: SceneRow;
  worldId: string;
  resolve: ReturnType<typeof makeResolver>;
  open: boolean;
  first: boolean;
  last: boolean;
  onMove: (d: -1 | 1) => void;
  onMark: (s: Status) => void;
}) {
  const f = s.fields;
  const done = s.status === "played" || s.status === "skipped";
  const dialogue = parseDialogue(f.dialogue);
  const outcomes = parseOutcomes(f.outcomes);
  const where = f.location ? resolve(f.location) : undefined;
  // The move arrows sit outside the summary (#127), so center them on it by measuring:
  // the summary is one or two lines, and wraps on narrow screens (Carter, Dec 5).
  const sumRef = useRef<HTMLElement>(null);
  const arrowsRef = useRef<HTMLDivElement>(null);
  const [arrowsTop, setArrowsTop] = useState<number>();
  useEffect(() => {
    const sum = sumRef.current;
    const arrows = arrowsRef.current;
    if (!sum || !arrows) return;
    const fit = () => setArrowsTop(Math.max(0, Math.round((sum.offsetHeight - arrows.offsetHeight) / 2)));
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(sum);
    ro.observe(arrows);
    return () => ro.disconnect();
  }, [done]);
  return (
    <li aria-label={`Scene: ${s.name}`} className={`relative rounded-lg border bg-surface ${s.status === "maybe" ? "border-dashed border-border" : "border-border"} ${done ? "opacity-60" : ""}`}>
      <details open={open} className="group">
        <summary ref={sumRef} className="flex min-h-11 cursor-pointer list-none items-center gap-2 px-3 py-2">
          <span className="min-w-0 flex-1">
            <span className="flex flex-wrap items-center gap-1.5">
              <span className="font-semibold">{s.name}</span>
              {f.kind && <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${KIND_STYLE[f.kind] ?? KIND_STYLE.travel}`}>{f.kind}</span>}
              {s.status === "maybe" && <span className="text-xs text-muted italic">might not happen</span>}
              {done && <span className="text-xs text-muted">{s.status}</span>}
            </span>
            {(f.goal || s.summary) && <span className="block text-sm text-muted">{f.goal || s.summary}</span>}
          </span>
          {/* Room for the move arrows, which sit over this spot outside the summary. */}
          {!done && <span aria-hidden className="w-[4.75rem] shrink-0" />}
          <span aria-hidden className="text-muted transition group-open:rotate-90">
            ›
          </span>
        </summary>
        <div className="prose-lite flex flex-col gap-2 border-t border-border px-3 py-2 text-sm">
          {where && (
            <p>
              <span className="font-medium">Where:</span>{" "}
              <Link href={where.href} className="mention">
                {where.name}
              </Link>
            </p>
          )}
          {f.cast && (
            <div className="flex flex-wrap gap-1">
              <span className="font-medium">Who&rsquo;s here:</span> <Markdown text={f.cast.replace(/\n+/g, ", ")} resolve={resolve} className="inline" />
            </div>
          )}
          {f.read_aloud && (
            <blockquote className="read-aloud" aria-label="Read aloud">
              <Markdown text={f.read_aloud} resolve={resolve} />
            </blockquote>
          )}
          {dialogue.length > 0 && (
            <div aria-label="Dialogue" role="group" className="flex flex-col gap-1">
              <p className="text-xs font-semibold text-muted uppercase">Dialogue</p>
              <ul className="!list-none !pl-0">
                {dialogue.map((d, n) =>
                  d.kind === "line" ? (
                    <li key={n}>
                      {d.speaker && (d.speaker.id ? <Link href={`/w/${worldId}/lore/${d.speaker.id}`} className="mention font-semibold">{d.speaker.name}</Link> : <span className="font-semibold">{d.speaker.name}</span>)}: <q className="italic">{d.text}</q>
                    </li>
                  ) : d.kind === "branch" ? (
                    <li key={n} className="ml-4 border-l-2 border-border pl-2">
                      <span className="font-medium">{d.when}:</span> <Markdown text={d.text} resolve={resolve} className="inline" />
                    </li>
                  ) : (
                    <li key={n} className="text-muted">
                      <Markdown text={d.text} resolve={resolve} className="inline" />
                    </li>
                  ),
                )}
              </ul>
            </div>
          )}
          {outcomes.length > 0 && (
            <div aria-label="Possible outcomes" role="group" className="flex flex-col gap-1">
              <p className="text-xs font-semibold text-muted uppercase">Possible outcomes</p>
              <ul>
                {outcomes.map((o, n) => (
                  <li key={n}>
                    <Markdown text={o.text} resolve={resolve} className="inline" />
                  </li>
                ))}
              </ul>
            </div>
          )}
          <div className="flex flex-wrap items-center gap-1.5 pt-1">
            {!done && (
              <>
                <button type="button" onClick={() => onMark(s.status === "maybe" ? "ready" : "maybe")} className={`${buttonQuiet} min-h-9 px-3`}>
                  {s.status === "maybe" ? "Will happen" : "Might not happen"}
                </button>
                <button type="button" onClick={() => onMark("played")} className={`${buttonQuiet} min-h-9 px-3`}>
                  Played
                </button>
              </>
            )}
            {done && (
              <button type="button" onClick={() => onMark("ready")} className={`${buttonQuiet} min-h-9 px-3`}>
                Not played yet
              </button>
            )}
            <Link href={`/w/${worldId}/lore/${s.id}/edit`} className="ml-auto text-sm text-accent hover:underline">
              Edit
            </Link>
          </div>
        </div>
      </details>
      {/* Outside the summary so they work while the scene is collapsed and don't toggle it (#127). */}
      {!done && (
        <div ref={arrowsRef} className="absolute top-1 right-7 flex gap-1" style={arrowsTop === undefined ? undefined : { top: arrowsTop }}>
          <button type="button" aria-label={`Move ${s.name} earlier`} title="Move earlier" disabled={first} onClick={() => onMove(-1)} className={`${buttonQuiet} min-h-9 min-w-9 px-2`}>
            ↑
          </button>
          <button type="button" aria-label={`Move ${s.name} later`} title="Move later" disabled={last} onClick={() => onMove(1)} className={`${buttonQuiet} min-h-9 min-w-9 px-2`}>
            ↓
          </button>
        </div>
      )}
    </li>
  );
}
