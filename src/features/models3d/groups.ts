import { typeDef } from "@/features/lore/registry";

/** Entry types worth a 3D model, in the order the picker shows them. */
export const MODEL_TYPES = ["pc", "npc", "creature", "location", "item", "deity", "faction"];

export function entryGroups(rows: { id: string; name: string; type: string }[]) {
  return MODEL_TYPES.flatMap((t) => {
    const options = rows.filter((r) => r.type === t).map((r) => ({ id: r.id, name: r.name }));
    return options.length ? [{ label: typeDef(t).plural, options }] : [];
  });
}
