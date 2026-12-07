import "server-only";
import { requireUser } from "@/features/worlds/data";

/** Entries players have met in this campaign (any reveal row that isn't hidden), and every link in the world. */
export async function campaignScopeInputs(worldId: string, campaignId: string) {
  const { supabase } = await requireUser();
  const [states, links] = await Promise.all([
    supabase.from("entity_campaign_state").select("entity_id, tier, revealed").eq("campaign_id", campaignId),
    supabase.from("entity_links").select("source_id, target_id").eq("world_id", worldId).limit(5000),
  ]);
  return {
    met: (states.data ?? []).filter((s) => s.revealed && s.tier !== "hidden").map((s) => s.entity_id),
    links: links.data ?? [],
  };
}

/** Can this campaign's players see this page? Mirrors player_wiki(): hidden wins, else party-visible or revealed. */
export async function playersKnow(entityId: string, campaignId: string, visibility: string) {
  const { supabase } = await requireUser();
  const { data } = await supabase.from("entity_campaign_state").select("tier, revealed").eq("entity_id", entityId).eq("campaign_id", campaignId).maybeSingle();
  const tier = data?.tier ?? "full";
  return tier !== "hidden" && (visibility === "party" || visibility === "public" || Boolean(data?.revealed));
}
