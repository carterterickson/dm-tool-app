// Rehearse aloud lines (usage test pick, Dec 10). Pure, so it is unit-tested.
import type { PrepBlock } from "@/features/blocks/catalog";

export type RehearseLine = { id: string; blockId: string; key: "read_aloud" | "npc_lines"; label: string; text: string };

/** The lines worth saying out loud before the session: each block's read-aloud, then its NPC lines. */
export function rehearseLines(order: string[], blocks: PrepBlock[], fields: Record<string, Record<string, string>>): RehearseLine[] {
  const out: RehearseLine[] = [];
  for (const id of order) {
    const b = blocks.find((x) => x.id === id);
    if (!b) continue;
    const f = { ...b.fields, ...(fields[id] ?? {}) };
    const ra = (f.read_aloud ?? "").trim();
    if (ra) out.push({ id: `${id}:ra`, blockId: id, key: "read_aloud", label: `Read aloud · ${b.name}`, text: ra });
    (f.npc_lines ?? "")
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean)
      .forEach((l, i) => out.push({ id: `${id}:npc:${i}`, blockId: id, key: "npc_lines", label: `NPC line · ${b.name}`, text: l }));
  }
  return out;
}

/** Replaces one line inside a block field: the whole read-aloud, or one line of the NPC lines. */
export function replaceLine(field: string, line: RehearseLine, next: string) {
  if (line.key === "read_aloud") return next;
  return field
    .split("\n")
    .map((l) => (l.trim() === line.text ? next : l))
    .join("\n");
}
