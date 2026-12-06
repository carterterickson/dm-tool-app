import "server-only";
import { entriesById } from "@/features/compendium/data";
import { readBody } from "@/features/lore/data";
import { requireUser } from "@/features/worlds/data";
import { monsterInfo, parseFoes, type FoeGroup, type MonsterInfo } from "./encounter";

export type EncounterRow = {
  id: string;
  name: string;
  status: string;
  summary: string;
  fields: Record<string, string>;
  groups: FoeGroup[];
};

/** A campaign's encounters with their DM-only fields (monsters, tactics, morale). */
export async function campaignEncounters(campaignId: string, ids?: string[]): Promise<EncounterRow[]> {
  const { supabase } = await requireUser();
  let q = supabase
    .from("entities")
    .select("id, name, status, summary, fields, entity_secrets(body)")
    .eq("campaign_id", campaignId)
    .eq("type", "encounter")
    .is("archived_at", null);
  if (ids) q = q.in("id", ids);
  const { data, error } = await q.order("updated_at", { ascending: false }).limit(200);
  if (error) throw new Error(error.message);
  return data.map((r) => {
    const secret = Array.isArray(r.entity_secrets) ? r.entity_secrets[0] : r.entity_secrets;
    const fields = { ...((r.fields ?? {}) as Record<string, string>), ...(readBody(secret?.body).fields ?? {}) };
    return { id: r.id, name: r.name, status: r.status, summary: r.summary, fields, groups: parseFoes(fields.foes) };
  });
}

/** Stat block facts for every library monster the encounters use. Book index rows borrow the SRD's numbers. */
export async function monstersFor(groups: FoeGroup[]): Promise<Record<string, MonsterInfo>> {
  const ids = [...new Set(groups.map((g) => g.libId).filter((x): x is string => !!x))];
  return Object.fromEntries((await monsterInfos(ids)).map((m) => [m.id, m]));
}

/**
 * Stat block facts by Library id. A book index row with no SRD text has no stat block, so its
 * CR comes from the row's own `cr` column (#126: Goblin showed "CR ? · 0 XP" once added).
 */
export async function monsterInfos(ids: string[]): Promise<MonsterInfo[]> {
  if (!ids.length) return [];
  const { supabase } = await requireUser();
  const [found, crs] = await Promise.all([
    entriesById(ids),
    supabase.from("compendium_entries").select("id, cr, creature_type").in("id", ids),
  ]);
  const col = new Map((crs.data ?? []).map((r) => [r.id, r]));
  return [...found.values()].map((e) => {
    const info = monsterInfo(e.id, e.name, e.data);
    const row = col.get(e.id);
    return { ...info, cr: info.cr ?? row?.cr ?? null, type: info.type || (row?.creature_type ?? "") };
  });
}

/** Encounters in worlds the user runs, newest first, for "Add to encounter" on Library pages. */
export async function myEncounters(): Promise<{ id: string; name: string; campaign: string }[]> {
  const { supabase, user } = await requireUser();
  const { data } = await supabase
    .from("entities")
    .select("id, name, campaign_id, worlds!inner(owner_id, campaigns(id, name))")
    .eq("type", "encounter")
    .eq("worlds.owner_id", user.id)
    .not("campaign_id", "is", null)
    .is("archived_at", null)
    .order("updated_at", { ascending: false })
    .limit(50);
  type Row = { id: string; name: string; campaign_id: string; worlds: { campaigns: { id: string; name: string }[] } | null };
  return ((data ?? []) as unknown as Row[]).map((r) => ({ id: r.id, name: r.name, campaign: r.worlds?.campaigns.find((c) => c.id === r.campaign_id)?.name ?? "" }));
}
