import "server-only";
import type { requireUser } from "@/features/worlds/data";

type Client = Awaited<ReturnType<typeof requireUser>>["supabase"];

/** Links a finished .glb (and render) to the request's entry and marks the request done. */
export async function linkModel(supabase: Client, id: string, modelAssetId: string, renderAssetId: string | null) {
  const { data: req } = await supabase.from("model_requests").select("world_id, campaign_id, entity_id, name").eq("id", id).maybeSingle();
  if (!req) throw new Error("Request not found");
  if (req.entity_id) {
    const links = [{ asset_id: modelAssetId, entity_id: req.entity_id, world_id: req.world_id, role: "other" as const }];
    if (renderAssetId) links.push({ asset_id: renderAssetId, entity_id: req.entity_id, world_id: req.world_id, role: "other" as const });
    const { error: le } = await supabase.from("asset_links").upsert(links, { ignoreDuplicates: true });
    if (le) throw new Error(le.message);
  }
  // Named after the request, not the uploaded file ("captain-orrin-galt-web.glb", "three-quarter.png").
  await supabase.from("assets").update({ name: `${req.name} (3D model)`, tags: ["3d", "model"], folder: "3D models" }).eq("id", modelAssetId);
  if (renderAssetId) await supabase.from("assets").update({ name: `${req.name} (3D render)`, tags: ["3d", "render"], folder: "3D models" }).eq("id", renderAssetId);
  const { error } = await supabase
    .from("model_requests")
    .update({ status: "done", model_asset_id: modelAssetId, render_asset_id: renderAssetId, done_at: new Date().toISOString() })
    .eq("id", id);
  if (error) throw new Error(error.message);
  return req;
}
