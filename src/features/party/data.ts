import "server-only";
import { requireUser } from "@/features/worlds/data";
import type { Stats } from "./quick-stats";
import { statsFromSheet } from "./sheet-stats";

/** Each PC's numbers from its player's sheet, by PC id (card #534). PCs without a sheet, or in a campaign with sync off, are left out. */
export async function partySheetStats(pcIds: string[]): Promise<Record<string, Stats>> {
  if (!pcIds.length) return {};
  const { supabase } = await requireUser();
  const { data, error } = await supabase.from("pc_sheets").select("entity_id, campaign_id, stats").in("entity_id", pcIds);
  if (error) return {};
  // A campaign whose DM turned sheet sync off keeps typed numbers (Players settings).
  const campaigns = [...new Set((data ?? []).map((r) => r.campaign_id))];
  const { data: off } = campaigns.length ? await supabase.from("player_settings").select("campaign_id").in("campaign_id", campaigns).eq("sync_stats", false) : { data: [] };
  const noSync = new Set((off ?? []).map((r) => r.campaign_id));
  const out: Record<string, Stats> = {};
  for (const r of data ?? []) {
    if (noSync.has(r.campaign_id)) continue;
    const s = statsFromSheet(r.stats as Record<string, unknown>);
    if (s) out[r.entity_id] = s;
  }
  return out;
}
