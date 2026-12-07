import "server-only";
import { requireUser } from "@/features/worlds/data";
import { readDoc, type BuildDoc } from "./doc";
import { designPath, readDesignFile } from "./save";

/** The editable design behind a built map, or null when the map wasn't built here. */
export async function builtDesign(worldId: string, mapId: string): Promise<BuildDoc | null> {
  const { supabase } = await requireUser();
  const { data: m } = await supabase.from("maps").select("world_id, name").eq("id", mapId).maybeSingle();
  if (!m || m.world_id !== worldId) return null;
  const { data } = await supabase.storage.from("assets").download(designPath(worldId, mapId));
  if (!data) return null;
  const doc = readDoc(readDesignFile(await data.text()));
  return doc ? { ...doc, name: m.name } : null;
}
