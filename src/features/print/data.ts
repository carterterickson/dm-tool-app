import "server-only";
import { requireUser } from "@/features/worlds/data";

/** Signed portrait URLs by entity id, for name tents (T-09.05.02). Empty when there are none. */
export async function portraitUrls(worldId: string, entityIds: string[]): Promise<Record<string, string>> {
  if (!entityIds.length) return {};
  const { supabase } = await requireUser();
  const { data: links } = await supabase
    .from("asset_links")
    .select("entity_id, asset_id")
    .eq("world_id", worldId)
    .eq("role", "portrait")
    .in("entity_id", entityIds.slice(0, 500));
  if (!links?.length) return {};
  const { data: assets } = await supabase.from("assets").select("id, path, kind").in("id", [...new Set(links.map((l) => l.asset_id))]);
  const pathOf = new Map((assets ?? []).filter((a) => a.kind === "image").map((a) => [a.id, a.path]));
  const pick = new Map<string, string>();
  for (const l of links) {
    const path = pathOf.get(l.asset_id);
    if (path && !pick.has(l.entity_id)) pick.set(l.entity_id, path);
  }
  if (!pick.size) return {};
  const { data } = await supabase.storage.from("assets").createSignedUrls([...new Set(pick.values())], 3600);
  const url = new Map((data ?? []).flatMap((d) => (d.signedUrl && d.path ? [[d.path, d.signedUrl] as [string, string]] : [])));
  return Object.fromEntries([...pick].flatMap(([id, path]) => (url.has(path) ? [[id, url.get(path)!]] : [])));
}
