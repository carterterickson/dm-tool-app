"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/features/worlds/data";
import { tripoReady } from "./tripo/config";
import { importRapidPicture, rapidLibrary, type RapidPicture } from "./tripo/rapid-pictures";

// Pictures from Rapid Assets on an entry and on Assets → AI pictures (Carter, Dec 9). DM-only:
// every write runs with the DM's session, so RLS turns anyone else down.

const uuid = z.uuid();
const message = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong. Try again.");

/** The DM's latest pictures on rapidassets.ai. */
export async function rapidPictures(): Promise<{ ok: true; pictures: RapidPicture[] } | { ok: false; error: string }> {
  if (!tripoReady()) return { ok: false, error: "Rapid Assets isn't set up on the server yet." };
  const { supabase, user } = await requireUser();
  try {
    return { ok: true, pictures: await rapidLibrary(supabase, user.id) };
  } catch (e) {
    return { ok: false, error: message(e) };
  }
}

/** One click: a Rapid Assets picture into Assets, onto the entry, and into the log. */
export async function bringInRapidPicture(input: { worldId: string; entityId?: string | null; jobId: string; prompt?: string }): Promise<{ ok: true; placed: "portrait" | "option" | null } | { ok: false; error: string }> {
  const worldId = uuid.parse(input.worldId);
  const entityId = input.entityId ? uuid.parse(input.entityId) : null;
  const jobId = z.string().regex(/^[A-Za-z0-9_-]{3,120}$/).parse(input.jobId);
  const { supabase, user } = await requireUser();
  try {
    const r = await importRapidPicture(supabase, user.id, { worldId, entityId, jobId, prompt: input.prompt?.slice(0, 2000) });
    revalidatePath(`/w/${worldId}/assets`, "layout");
    if (entityId) revalidatePath(`/w/${worldId}/lore/${entityId}`);
    return { ok: true, placed: r.placed };
  } catch (e) {
    return { ok: false, error: message(e) };
  }
}

/** "Use this one": makes another picture the entry's picture; the old one stays as an option. */
export async function switchEntityPicture(input: { entityId: string; assetId: string }) {
  const entityId = uuid.parse(input.entityId);
  const assetId = uuid.parse(input.assetId);
  const { supabase } = await requireUser();
  const { data: a } = await supabase.from("assets").select("world_id").eq("id", assetId).single();
  if (!a) throw new Error("Picture not found");
  const { data: old } = await supabase.from("asset_links").select("asset_id").eq("entity_id", entityId).eq("role", "portrait");
  await supabase.from("asset_links").delete().eq("entity_id", entityId).eq("role", "portrait");
  const keep = (old ?? []).filter((o) => o.asset_id !== assetId).map((o) => ({ asset_id: o.asset_id, entity_id: entityId, world_id: a.world_id, role: "other" as const }));
  if (keep.length) await supabase.from("asset_links").upsert(keep, { ignoreDuplicates: true });
  await supabase.from("asset_links").delete().eq("entity_id", entityId).eq("asset_id", assetId).eq("role", "other");
  const { error } = await supabase.from("asset_links").upsert({ asset_id: assetId, entity_id: entityId, world_id: a.world_id, role: "portrait" });
  if (error) throw new Error(error.message);
  revalidatePath(`/w/${a.world_id}/lore/${entityId}`);
}
