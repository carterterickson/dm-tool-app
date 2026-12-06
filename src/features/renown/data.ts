import "server-only";
import { readBody } from "@/features/lore/data";
import { requireUser } from "@/features/worlds/data";
import type { Track } from "./renown";

/** The campaign's renown tracks (F-07.07). */
export async function renownTracks(campaignId: string): Promise<Track[]> {
  const { supabase } = await requireUser();
  const { data, error } = await supabase.from("entities").select("id, name, fields").eq("campaign_id", campaignId).eq("type", "renown").is("archived_at", null).order("name");
  if (error) throw new Error(error.message);
  return (data ?? []).map((r) => ({ id: r.id, name: r.name, fields: (r.fields ?? {}) as Record<string, string> }));
}

/** Current attitude toward the party of each tracked faction (a DM-only field), keyed by entity id. */
export async function renownAttitudes(tracks: Track[]): Promise<Record<string, string>> {
  const ids = [...new Set(tracks.map((t) => t.fields.toward).filter(Boolean))];
  if (!ids.length) return {};
  const { supabase } = await requireUser();
  const { data, error } = await supabase.from("entities").select("id, fields, entity_secrets(body)").in("id", ids);
  if (error) throw new Error(error.message);
  const out: Record<string, string> = {};
  for (const r of data ?? []) {
    const secret = Array.isArray(r.entity_secrets) ? r.entity_secrets[0] : r.entity_secrets;
    const attitude = readBody(secret?.body).fields?.attitude ?? ((r.fields ?? {}) as Record<string, string>).attitude;
    if (attitude) out[r.id] = attitude;
  }
  return out;
}
