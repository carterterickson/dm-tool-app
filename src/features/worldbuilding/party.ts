import type { WbRow } from "./ui";

/** "Tiefling warlock 3" → 3. PCs without a trailing level count as level 1. */
export function pcLevels(rows: WbRow[]): number[] {
  return rows
    .filter((r) => r.type === "pc" && r.status !== "retired" && r.status !== "dead")
    .map((r) => Number(r.summary.match(/(\d{1,2})\s*$/)?.[1] ?? 1));
}
