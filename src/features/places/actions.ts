"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/features/worlds/data";
import { PLACE_TYPES } from "./types";

const input = z.object({ campaignId: z.uuid(), placeId: z.uuid().nullable() });

/** Sets where the party is now (T-08.01.07). Only the world's DM can; RLS enforces it. */
export async function setCurrentPlace(raw: { campaignId: string; placeId: string | null }) {
  const { campaignId, placeId } = input.parse(raw);
  const { supabase } = await requireUser();
  if (placeId) {
    const { data: e } = await supabase.from("entities").select("type").eq("id", placeId).single();
    if (!e || !(PLACE_TYPES as readonly string[]).includes(e.type)) throw new Error("The party can only be at a location or site");
  }
  const { data, error } = await supabase.from("campaigns").update({ current_place_id: placeId }).eq("id", campaignId).select("world_id");
  if (error) throw new Error(/current_place_id/.test(error.message) ? "Run the current-place SQL in Supabase first" : error.message);
  if (!data?.length) throw new Error("Only the DM can move the party");
  revalidatePath(`/w/${data[0].world_id}`, "layout");
}
