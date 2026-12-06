// The cockpit's NPC list (Carter, Dec 2 review #108: "there are no NPCs for me to click on").
// Pure, so it is unit-tested.

import { extractMentions } from "@/lib/markdown";
import type { SceneRow } from "@/features/scenes/scene";
import type { Prep } from "@/features/sessions/prep";

type Entry = { id: string; name: string; type: string };
export type CastRow = { id: string; name: string; where: string };

/**
 * NPCs named in tonight's open scenes first (with the scene), then in the prep sheet.
 * With none, `fallback` lists the world's NPCs so there is always someone to open.
 */
export function castFor(prep: Prep, scenes: SceneRow[], index: Entry[]): { rows: CastRow[]; fallback: boolean } {
  const npc = new Map(index.filter((e) => e.type === "npc").map((e) => [e.id, e]));
  const rows = new Map<string, CastRow>();
  const add = (text: string, where: string) => {
    for (const m of extractMentions(text)) {
      const e = npc.get(m.id);
      if (e && !rows.has(e.id)) rows.set(e.id, { id: e.id, name: e.name, where });
    }
  };
  for (const s of scenes.filter((s) => s.status !== "played" && s.status !== "skipped"))
    add([s.fields.cast, s.fields.dialogue, s.summary].filter(Boolean).join("\n"), s.name);
  for (const sec of prep.sections.filter((s) => !s.hidden)) for (const it of sec.items) add(it.text, sec.key === "npcs" ? "Prep" : sec.title);
  if (rows.size) return { rows: [...rows.values()], fallback: false };
  const all = [...npc.values()].sort((a, b) => a.name.localeCompare(b.name)).slice(0, 12);
  return { rows: all.map((e) => ({ id: e.id, name: e.name, where: "" })), fallback: true };
}
