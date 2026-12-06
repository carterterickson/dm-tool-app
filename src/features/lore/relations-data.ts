import "server-only";
import { requireUser } from "@/features/worlds/data";
import { readBody } from "./data";
import type { RelRow, TableRel } from "./relations";

export const GRAPH_TYPES = ["npc", "pc", "faction", "deity"];

/** People, factions and gods of a world with DM fields merged in, for the relationship graph. */
export async function relationRows(worldId: string): Promise<RelRow[]> {
  const { supabase } = await requireUser();
  const { data, error } = await supabase
    .from("entities")
    .select("id, name, type, fields, entity_secrets(body)")
    .eq("world_id", worldId)
    .in("type", GRAPH_TYPES)
    .is("archived_at", null)
    .order("name")
    .limit(2000);
  if (error) throw new Error(error.message);
  return (data ?? []).map((r) => {
    const secret = Array.isArray(r.entity_secrets) ? r.entity_secrets[0] : r.entity_secrets;
    return { id: r.id, name: r.name, type: r.type, fields: { ...((r.fields ?? {}) as Record<string, string>), ...(readBody(secret?.body).fields ?? {}) } };
  });
}

/** Rows of the relationships table for a world (T-01.05.01). */
export async function tableRelations(worldId: string): Promise<TableRel[]> {
  const { supabase } = await requireUser();
  const { data, error } = await supabase
    .from("relationships")
    .select("id, from_id, to_id, kind, label, reverse_label, attitude, note, since")
    .eq("world_id", worldId)
    .order("created_at")
    .limit(5000);
  if (error) throw new Error(error.message);
  return data ?? [];
}

/** Pairs the DM settled on Possible duplicates: marked "not duplicates", or linked by a relationship. */
export async function settledPairs(worldId: string): Promise<Set<string>> {
  const { supabase } = await requireUser();
  const [dis, rel] = await Promise.all([
    supabase.from("duplicate_dismissals").select("a_id, b_id").eq("world_id", worldId).limit(10000),
    supabase.from("relationships").select("from_id, to_id").eq("world_id", worldId).limit(10000),
  ]);
  const key = (a: string, b: string) => (a < b ? `${a}|${b}` : `${b}|${a}`);
  // Before the SQL is run the dismissals table is missing: show every pair rather than fail.
  return new Set([...(dis.error ? [] : (dis.data ?? []).map((r) => key(r.a_id, r.b_id))), ...(rel.data ?? []).map((r) => key(r.from_id, r.to_id))]);
}

/** Every relationship label used in the world, for the "How they connect" list. */
export async function usedLabels(worldId: string): Promise<string[]> {
  const { supabase } = await requireUser();
  const { data } = await supabase.from("relationships").select("label").eq("world_id", worldId).limit(10000);
  return (data ?? []).map((r) => r.label);
}
