"use client";

import { RelationGraph } from "@/features/lore/relation-graph";
import type { RelInput } from "@/features/lore/relationship-actions";
import type { RelRow, TableRel } from "@/features/lore/relations";

let n = 0;
/** Preview stand-in for the relationship actions: nothing is saved. */
const fakeAdd = async (i: RelInput): Promise<TableRel> => ({
  id: `00000000-0000-4000-8000-00000000f${String(++n).padStart(3, "0")}`,
  from_id: i.from,
  to_id: i.to,
  kind: i.kind,
  label: i.label ?? "",
  reverse_label: i.reverse ?? "",
  attitude: i.attitude,
  note: i.note ?? "",
  since: i.since ?? "",
});

export function PreviewGraph({ worldId, rows }: { worldId: string; rows: RelRow[] }) {
  return <RelationGraph worldId={worldId} rows={rows} preview onAdd={fakeAdd} onRemove={async () => {}} />;
}
