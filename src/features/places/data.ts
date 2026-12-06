import "server-only";
import { requireUser } from "@/features/worlds/data";
import type { CampaignPlace } from "./types";

/**
 * Each live campaign in a world and where its party is. Reads the column optionally, so pages
 * keep working before the current-place SQL has run.
 */
export async function campaignPlaces(worldId: string): Promise<CampaignPlace[]> {
  const { supabase } = await requireUser();
  const { data } = await supabase.from("campaigns").select("*").eq("world_id", worldId).is("archived_at", null).order("created_at");
  return (data ?? []).map((c) => ({ id: c.id, name: c.name, placeId: (c as { current_place_id?: string | null }).current_place_id ?? null }));
}
