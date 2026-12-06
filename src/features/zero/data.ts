import "server-only";
import { readBody } from "@/features/lore/data";
import { requireUser } from "@/features/worlds/data";
import { GUIDE_TYPE, ZERO_TAG } from "./zero";

export type ZeroPc = { id: string; name: string; summary: string; status: string; fields: Record<string, string> };
export type ZeroAnswer = { id: string; name: string; summary: string; md: string };
export type ZeroGuide = { id: string; summary: string; fields: Record<string, string> } | null;

const merged = (r: { fields: unknown; entity_secrets?: unknown }) => {
  const s = r.entity_secrets as { body: unknown } | { body: unknown }[] | null | undefined;
  const secret = Array.isArray(s) ? s[0] : s;
  return { ...((r.fields ?? {}) as Record<string, string>), ...(readBody(secret?.body as never).fields ?? {}) };
};

/** Everything the session zero page needs: the guide, PCs with DM notes, and answers so far. */
export async function zeroData(worldId: string, campaignId: string) {
  const { supabase } = await requireUser();
  const [guide, pcs, answers, campaign] = await Promise.all([
    supabase.from("entities").select("id, summary, fields").eq("campaign_id", campaignId).eq("type", GUIDE_TYPE).is("archived_at", null).order("created_at").limit(1).maybeSingle(),
    supabase.from("entities").select("id, name, summary, status, fields, entity_secrets(body)").eq("campaign_id", campaignId).eq("type", "pc").is("archived_at", null).order("name"),
    supabase.from("entities").select("id, name, summary, body").eq("world_id", worldId).eq("type", "lore").contains("tags", [ZERO_TAG]).is("archived_at", null).order("created_at"),
    supabase.from("campaigns").select("summary").eq("id", campaignId).maybeSingle(),
  ]);
  const { data: castRows } = await supabase
    .from("entities")
    .select("id, name, type, summary, fields, entity_secrets(body)")
    .eq("world_id", worldId)
    .in("type", ["faction", "npc", "location"])
    .contains("tags", [ZERO_TAG])
    .is("archived_at", null)
    .order("created_at");
  const { data: factionRows } = await supabase.from("entities").select("id, name").eq("world_id", worldId).eq("type", "faction").is("archived_at", null).order("name").limit(200);
  if (pcs.error) throw new Error(pcs.error.message);
  return {
    pitch: campaign.data?.summary ?? "",
    guide: guide.data ? { id: guide.data.id, summary: guide.data.summary, fields: (guide.data.fields ?? {}) as Record<string, string> } : null,
    pcs: (pcs.data ?? []).filter((p) => !["retired", "dead"].includes(p.status)).map((p) => ({ id: p.id, name: p.name, summary: p.summary, status: p.status, fields: merged(p) })),
    factions: (factionRows ?? []).map((f) => ({ id: f.id, name: f.name })),
    cast: (castRows ?? []).map((c) => ({ id: c.id, name: c.name, type: c.type, summary: c.summary, fields: merged(c) })),
    answers: (answers.data ?? []).map((a) => ({ id: a.id, name: a.name, summary: a.summary, md: readBody(a.body).md ?? "" })),
  };
}
