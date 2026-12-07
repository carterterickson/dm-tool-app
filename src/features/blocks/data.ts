import "server-only";
import { readBody } from "@/features/lore/data";
import { requireUser } from "@/features/worlds/data";
import { BLOCK_TYPE_KEY, typeForScene, type BlockCard, type PrepBlock } from "./catalog";

const str = (v: unknown) => (typeof v === "string" ? v : "");

/**
 * The world's own blocks, plus the campaign scenes and encounters made before blocks existed,
 * so everything you built is on one shelf. Scenes and encounters still open their old pages.
 */
export async function worldBlocks(worldId: string, campaigns: { id: string }[]): Promise<BlockCard[]> {
  const { supabase } = await requireUser();
  const ids = campaigns.map((c) => c.id);
  const [own, old] = await Promise.all([
    supabase.from("entities").select("id, name, summary, fields").eq("world_id", worldId).eq("type", BLOCK_TYPE_KEY).is("archived_at", null).order("name").limit(500),
    ids.length
      ? supabase.from("entities").select("id, name, summary, type, fields, campaign_id").eq("world_id", worldId).in("type", ["scene", "encounter"]).in("campaign_id", ids).is("archived_at", null).order("name").limit(500)
      : Promise.resolve({ data: [], error: null }),
  ]);
  if (own.error) throw new Error(own.error.message);
  if (old.error) throw new Error(old.error.message);
  const mine: BlockCard[] = (own.data ?? []).map((r) => {
    const f = (r.fields ?? {}) as Record<string, unknown>;
    return { id: r.id, name: r.name, summary: r.summary ?? "", type: str(f.block_type), variant: str(f.variant), job: str(f.job), source: "world", href: `/w/${worldId}/lore/${r.id}` };
  });
  const sessions: BlockCard[] = (old.data ?? []).map((r) => {
    const f = (r.fields ?? {}) as Record<string, unknown>;
    const encounter = r.type === "encounter";
    return {
      id: r.id,
      name: r.name,
      summary: r.summary ?? "",
      type: encounter ? "fight" : typeForScene(str(f.kind)),
      variant: "",
      job: "",
      source: "session",
      href: encounter ? `/w/${worldId}/c/${r.campaign_id}/encounters/${r.id}` : `/w/${worldId}/lore/${r.id}`,
    };
  });
  return [...mine, ...sessions];
}

/** The world's blocks for the prep page, with every field (DM-only ones too) so Deepen can show and edit them. */
export async function prepBlocks(worldId: string): Promise<PrepBlock[]> {
  const { supabase } = await requireUser();
  const { data, error } = await supabase.from("entities").select("id, name, summary, fields").eq("world_id", worldId).eq("type", BLOCK_TYPE_KEY).is("archived_at", null).order("name").limit(500);
  if (error) throw new Error(error.message);
  const rows = data ?? [];
  const { data: secrets, error: secError } = rows.length
    ? await supabase.from("entity_secrets").select("entity_id, body").in("entity_id", rows.map((r) => r.id))
    : { data: [], error: null };
  if (secError) throw new Error(secError.message);
  const dm = new Map((secrets ?? []).map((s) => [s.entity_id, readBody(s.body).fields ?? {}]));
  return rows.map((r) => {
    const open = Object.fromEntries(Object.entries((r.fields ?? {}) as Record<string, unknown>).filter((kv): kv is [string, string] => typeof kv[1] === "string"));
    const fields = { ...open, ...(dm.get(r.id) ?? {}) };
    return { id: r.id, name: r.name, summary: r.summary ?? "", type: fields.block_type ?? "", variant: fields.variant ?? "", job: fields.job ?? "", source: "world", href: `/w/${worldId}/lore/${r.id}`, fields };
  });
}
