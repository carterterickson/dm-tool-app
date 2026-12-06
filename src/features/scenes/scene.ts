// Scenes (F-04.04): pure helpers for the scene entity's text fields. No new tables.

import { extractMentions } from "@/lib/markdown";

export const SCENE_TYPE = "scene";
export const SCENE_KINDS = ["social", "combat", "exploration", "puzzle", "travel"] as const;

export type SceneRow = { id: string; name: string; status: string; summary: string; fields: Record<string, string> };

export type DialogueLine =
  /** "@[Brann](id): Coin first, questions later." */
  | { kind: "line"; speaker: { id: string; name: string } | null; text: string }
  /** "If they threaten: He calls the watch." */
  | { kind: "branch"; when: string; text: string }
  | { kind: "note"; text: string };

const MENTION_AT_START = /^@\[([^\]]+)\]\(([^)]+)\)\s*[:—–-]\s*/;

/** Dialogue field, one entry per line: NPC lines, "If …:" branches, and plain notes. */
export function parseDialogue(text: string | undefined): DialogueLine[] {
  return (text ?? "")
    .split("\n")
    .map((l) => l.replace(/^[-*•]\s*/, "").trim())
    .filter(Boolean)
    .map((l): DialogueLine => {
      const who = l.match(MENTION_AT_START);
      if (who) return { kind: "line", speaker: { name: who[1], id: who[2] }, text: l.slice(who[0].length).trim() };
      const branch = l.match(/^((?:if|when|unless)\b[^:]{1,80}):\s*(.+)$/i);
      if (branch) return { kind: "branch", when: branch[1].trim(), text: branch[2].trim() };
      const named = l.match(/^([A-Z][\w' ]{0,30}):\s*(.+)$/);
      if (named) return { kind: "line", speaker: { name: named[1].trim(), id: "" }, text: named[2].trim() };
      return { kind: "note", text: l };
    });
}

export type Outcome = { text: string; links: { id: string; name: string }[] };

/** Possible outcomes, one per line, with the entities each one touches. */
export function parseOutcomes(text: string | undefined): Outcome[] {
  return (text ?? "")
    .split("\n")
    .map((l) => l.replace(/^[-*•]\s*/, "").trim())
    .filter(Boolean)
    .map((l) => ({ text: l, links: extractMentions(l).map((m) => ({ id: m.id, name: m.name })) }));
}

const orderOf = (s: SceneRow) => {
  const n = Number(s.fields.order);
  return s.fields.order?.trim() && Number.isFinite(n) ? n : Infinity;
};

/** Scenes still to play, in the suggested order; then played and skipped ones. */
export function sortScenes(list: SceneRow[]): SceneRow[] {
  const done = (s: SceneRow) => s.status === "played" || s.status === "skipped";
  return [...list].sort((a, b) => Number(done(a)) - Number(done(b)) || orderOf(a) - orderOf(b) || a.name.localeCompare(b.name));
}

/** Move one scene up or down among the open ones. Returns the new order (1, 2, 3 …) for every open scene. */
export function moveScene(list: SceneRow[], id: string, dir: -1 | 1): { id: string; order: number }[] {
  const open = sortScenes(list).filter((s) => s.status !== "played" && s.status !== "skipped");
  const i = open.findIndex((s) => s.id === id);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= open.length) return open.map((s, n) => ({ id: s.id, order: n + 1 }));
  [open[i], open[j]] = [open[j], open[i]];
  return open.map((s, n) => ({ id: s.id, order: n + 1 }));
}
