import "server-only";
import { requireUser } from "@/features/worlds/data";

/** Ids of this campaign's secrets that players can already see. */
export async function publishedSecrets(campaignId: string): Promise<string[]> {
  const { supabase } = await requireUser();
  const { data, error } = await supabase.from("entities").select("id").eq("campaign_id", campaignId).eq("type", "secret").neq("visibility", "dm").is("archived_at", null);
  if (error) throw new Error(error.message);
  return data.map((r) => r.id);
}
