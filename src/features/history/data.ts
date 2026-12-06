import "server-only";
import { requireUser } from "@/features/worlds/data";

const DAY = 86_400_000;

/** Saved versions of one entry, newest first. DM-only by RLS. */
export async function revisionsFor(entityId: string) {
  const { supabase } = await requireUser();
  const { data, error } = await supabase
    .from("entity_revisions")
    .select("id, entity, secret, changed_by, created_at")
    .eq("entity_id", entityId)
    .eq("action", "edit")
    .order("id", { ascending: false })
    .limit(30);
  if (error) throw new Error(error.message);
  return data;
}

/** Deleted entries still in the 30-day trash, newest first. */
export async function trash(worldId: string) {
  const { supabase } = await requireUser();
  const { data, error } = await supabase
    .from("entity_revisions")
    .select("id, entity_id, name, type, created_at")
    .eq("world_id", worldId)
    .eq("action", "delete")
    .gte("created_at", new Date(Date.now() - 30 * DAY).toISOString())
    .order("created_at", { ascending: false })
    .limit(200);
  if (error) throw new Error(error.message);
  return data;
}

/** Entries created or edited in the last `days` days (T-00.09.04). */
export async function recentlyChanged(worldId: string, days = 7) {
  const { supabase } = await requireUser();
  const since = new Date(Date.now() - days * DAY).toISOString();
  const { data, error } = await supabase
    .from("entities")
    .select("id, name, type, created_at, updated_at")
    .eq("world_id", worldId)
    .gte("updated_at", since)
    .order("updated_at", { ascending: false })
    .limit(300);
  if (error) throw new Error(error.message);
  return { since, rows: data };
}
