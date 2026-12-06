import "server-only";
import { readBody } from "@/features/lore/data";
import { requireUser } from "@/features/worlds/data";
import { SCENE_TYPE, sortScenes, type SceneRow } from "./scene";

/** A campaign's scenes with their DM-only fields (read-aloud, dialogue, outcomes), in suggested order. */
export async function campaignScenes(campaignId: string): Promise<SceneRow[]> {
  const { supabase } = await requireUser();
  const { data, error } = await supabase
    .from("entities")
    .select("id, name, status, summary, fields, entity_secrets(body)")
    .eq("campaign_id", campaignId)
    .eq("type", SCENE_TYPE)
    .is("archived_at", null)
    .limit(100);
  if (error) throw new Error(error.message);
  return sortScenes(
    data.map((r) => {
      const secret = Array.isArray(r.entity_secrets) ? r.entity_secrets[0] : r.entity_secrets;
      return { id: r.id, name: r.name, status: r.status, summary: r.summary, fields: { ...((r.fields ?? {}) as Record<string, string>), ...(readBody(secret?.body).fields ?? {}) } };
    }),
  );
}
