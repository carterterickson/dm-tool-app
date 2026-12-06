import type { EventRow } from "./api";

/** Server events plus locally added ones, deduped by id, oldest first. */
export function mergeEvents(server: EventRow[], local: EventRow[]): EventRow[] {
  const seen = new Set(server.map((e) => e.id));
  const extra = local.filter((e) => !seen.has(e.id));
  return extra.length ? [...server, ...extra].sort((a, b) => a.created_at.localeCompare(b.created_at)) : server;
}
