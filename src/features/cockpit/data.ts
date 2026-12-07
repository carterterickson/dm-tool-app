import { requireUser } from "@/features/worlds/data";

/** NPCs with their DM-only fields, for cockpit roleplay cards (F-05.08). DM access is enforced by RLS. */
export async function npcsForRoleplay(worldId: string) {
  const { supabase } = await requireUser();
  const { data, error } = await supabase
    .from("entities")
    .select("id, name, type, status, fields, entity_secrets(body)")
    .eq("world_id", worldId)
    .eq("type", "npc")
    .is("archived_at", null)
    .limit(2000);
  if (error) throw new Error(error.message);
  return data;
}

/**
 * Tonight's blocks for Run (Stage 4), with their DM-only fields merged in. RLS keeps the
 * secrets table to the world's DM. Missing or archived ids drop out; order follows `ids`.
 */
export async function runBlocks(worldId: string, ids: string[]): Promise<import("./run-blocks").RunBlock[]> {
  if (!ids.length) return [];
  const { supabase } = await requireUser();
  const { data, error } = await supabase
    .from("entities")
    .select("id, name, summary, fields, entity_secrets(body)")
    .eq("world_id", worldId)
    .eq("type", "block")
    .in("id", ids)
    .is("archived_at", null);
  if (error) throw new Error(error.message);
  const strs = (v: unknown) => Object.fromEntries(Object.entries(v && typeof v === "object" && !Array.isArray(v) ? v : {}).filter((e): e is [string, string] => typeof e[1] === "string"));
  const rows = (data ?? []).map((r) => {
    const secret = Array.isArray(r.entity_secrets) ? r.entity_secrets[0] : r.entity_secrets;
    const dm = strs((secret?.body as { fields?: unknown } | undefined)?.fields);
    const fields = { ...strs(r.fields), ...dm };
    return { id: r.id, name: r.name, summary: r.summary ?? "", type: fields.block_type ?? "", variant: fields.variant ?? "", job: fields.job ?? "", fields };
  });
  return ids.map((id) => rows.find((r) => r.id === id)).filter((r): r is NonNullable<typeof r> => !!r);
}
