// AI scene ideas for the New scene form (Carter, Dec 2 review #108). Pure, so it is unit-tested.

import { SCENE_KINDS } from "./scene";

export type SceneIdea = {
  name: string;
  summary: string;
  kind: string;
  goal: string;
  /** Names of the people in the scene, existing NPCs where they fit. */
  cast: string[];
  read_aloud: string;
  /** "Name: line" or "If …: response", one per entry. */
  dialogue: string[];
  outcomes: string[];
};

export type SceneDraft = { name: string; summary: string; fields: Record<string, string> };

type Known = { id: string; name: string; type: string };

/** Names the world already has become @mentions, so the scene links to its NPCs and places. */
function linkNames(text: string, known: Known[]) {
  let out = text;
  for (const k of [...known].sort((a, b) => b.name.length - a.name.length)) {
    if (k.name.length < 3) continue;
    const esc = k.name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    // Only bare names: skip ones already inside a mention.
    out = out.replace(new RegExp(`(?<!@\\[)\\b${esc}\\b(?![^\\[]*\\]\\()`, "g"), `@[${k.name}](${k.id})`);
  }
  return out;
}

/** The form's starting values for a picked idea. */
export function sceneDraft(idea: SceneIdea, known: Known[]): SceneDraft {
  const people = known.filter((k) => k.type === "npc" || k.type === "pc" || k.type === "faction");
  const kind = (SCENE_KINDS as readonly string[]).includes(idea.kind) ? idea.kind : "";
  const line = (l: string) => {
    const m = l.match(/^([^:]{1,60}):\s*(.+)$/);
    if (!m) return l.trim();
    const who = people.find((p) => p.name.toLowerCase() === m[1].trim().toLowerCase());
    return who ? `@[${who.name}](${who.id}): ${m[2].trim()}` : l.trim();
  };
  return {
    name: idea.name.trim().slice(0, 200),
    summary: idea.summary.trim().slice(0, 500),
    fields: {
      kind,
      goal: idea.goal.trim(),
      cast: idea.cast.map((n) => linkNames(n.trim(), people)).filter(Boolean).join(", "),
      read_aloud: idea.read_aloud.trim(),
      dialogue: idea.dialogue.map(line).filter(Boolean).join("\n"),
      outcomes: idea.outcomes.map((o) => linkNames(o.trim(), known)).filter(Boolean).join("\n"),
    },
  };
}
