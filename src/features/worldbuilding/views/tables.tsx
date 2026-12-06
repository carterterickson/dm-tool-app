import { TableRoller } from "@/features/tables/table-roller";
import type { RandomTable } from "@/features/tables/random";
import type { WbRow } from "../ui";

/** Random tables: built-ins, the world's own, nesting and scope (F-12.05). */
export function TablesView({ worldId, rows, preview }: { worldId: string; rows: WbRow[]; preview?: boolean }) {
  const tables: RandomTable[] = rows
    .filter((r) => r.type === "random_table")
    .map((r) => ({ id: r.id, name: r.name, rows: r.fields.rows ?? "", die: r.fields.die || undefined, where: r.fields.where || undefined }))
    .sort((a, b) => a.name.localeCompare(b.name));
  const places = rows
    .filter((r) => r.type === "culture" || r.type === "location")
    .map((r) => ({ id: r.id, name: r.name, type: r.type }))
    .sort((a, b) => a.name.localeCompare(b.name));
  return <TableRoller worldId={worldId} tables={tables} places={places} preview={preview} />;
}
