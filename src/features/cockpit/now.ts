import { sortScenes, type SceneRow } from "@/features/scenes/scene";
import type { Prep } from "@/features/sessions/prep";

/** One thing the table is doing now: a prepared scene, or a prep line when no scenes exist. */
export type NowItem =
  | { kind: "scene"; id: string; scene: SceneRow }
  | { kind: "prep"; id: string; section: number; item: number; text: string };

const SCENE_SECTIONS = ["strong_start", "scenes"];

/**
 * The scene in focus and the next few (cockpit "Now" card). Prepared scenes win;
 * a session with none falls back to the unticked strong start and potential scenes in prep.
 */
export function nowAndNext(scenes: SceneRow[], prep: Prep, more = 2): { now?: NowItem; next: NowItem[] } {
  const open = sortScenes(scenes).filter((s) => s.status !== "played" && s.status !== "skipped");
  const items: NowItem[] = open.length
    ? open.map((s) => ({ kind: "scene", id: s.id, scene: s }))
    : prep.sections.flatMap((sec, si) =>
        SCENE_SECTIONS.includes(sec.key) && !sec.hidden
          ? sec.items.flatMap((it, ii) => (it.done || !it.text.trim() ? [] : [{ kind: "prep" as const, id: it.id, section: si, item: ii, text: it.text }]))
          : [],
      );
  return { now: items[0], next: items.slice(1, 1 + more) };
}

/** Scene status changes travel between the Now card and the scene list as a window event. */
export const SCENE_EVENT = "dmtool:scene-status";
export type SceneEvent = { id: string; status: string };
export function announceScene(e: SceneEvent) {
  if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent<SceneEvent>(SCENE_EVENT, { detail: e }));
}
