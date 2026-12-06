"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { deleteWorldFully } from "@/features/sample/load";

const name = z.string().trim().min(1).max(120);
const id = z.uuid();

export async function createWorld(form: FormData) {
  const parsed = name.safeParse(form.get("name"));
  if (!parsed.success) return;
  const supabase = await createClient();
  const { error } = await supabase.from("worlds").insert({ name: parsed.data });
  if (error) throw new Error(error.message);
  revalidatePath("/", "layout");
}

export async function createCampaign(form: FormData) {
  const worldId = id.safeParse(form.get("worldId"));
  const parsed = name.safeParse(form.get("name"));
  if (!worldId.success || !parsed.success) return;
  const supabase = await createClient();
  const { error } = await supabase
    .from("campaigns")
    .insert({ world_id: worldId.data, name: parsed.data });
  if (error) throw new Error(error.message);
  revalidatePath("/", "layout");
}

/**
 * Add campaign: make it now and go straight into the setup steps. It starts as
 * "Untitled campaign"; the DM names it near the end, once its pitch is clear (note on #232).
 */
export async function createCampaignGuided(form: FormData) {
  const worldId = id.safeParse(form.get("worldId"));
  if (!worldId.success) return;
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("campaigns")
    .insert({ world_id: worldId.data, name: "Untitled campaign" })
    .select("id")
    .single();
  if (error) throw new Error(error.message);
  revalidatePath("/", "layout");
  redirect(`/w/${worldId.data}/c/${data.id}/setup`);
}

export async function setWorldArchived(form: FormData) {
  const worldId = id.safeParse(form.get("worldId"));
  if (!worldId.success) return;
  const archive = form.get("archive") === "true";
  const supabase = await createClient();
  const { error } = await supabase
    .from("worlds")
    .update({ archived_at: archive ? new Date().toISOString() : null })
    .eq("id", worldId.data);
  if (error) throw new Error(error.message);
  revalidatePath("/", "layout");
}

export async function setCampaignArchived(form: FormData) {
  const campaignId = id.safeParse(form.get("campaignId"));
  if (!campaignId.success) return;
  const archive = form.get("archive") === "true";
  const supabase = await createClient();
  const { error } = await supabase
    .from("campaigns")
    .update({ archived_at: archive ? new Date().toISOString() : null })
    .eq("id", campaignId.data);
  if (error) throw new Error(error.message);
  revalidatePath("/", "layout");
}

/** Delete a world and everything in it. The DM must type the world's name to confirm. */
export async function deleteWorld(form: FormData) {
  const worldId = id.safeParse(form.get("worldId"));
  if (!worldId.success) return;
  const supabase = await createClient();
  const { data: world } = await supabase.from("worlds").select("name").eq("id", worldId.data).maybeSingle();
  if (!world) return;
  if (String(form.get("confirm") ?? "").trim() !== world.name) throw new Error("Type the world's name exactly to delete it.");
  await deleteWorldFully(supabase, worldId.data);
  revalidatePath("/", "layout");
  redirect("/worlds");
}
