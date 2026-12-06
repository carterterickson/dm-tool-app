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
