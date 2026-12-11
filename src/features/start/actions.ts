"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { patchPrep } from "@/features/sessions/patch-prep";
import { newId, readPrep } from "@/features/sessions/prep";
import { PACKS } from "@/features/systems";
import { requireUser } from "@/features/worlds/data";
import { GUIDE_TYPE } from "@/features/zero/zero";
import type { Json } from "@/lib/supabase/types";
import { makeOpeningBlock } from "./opening";
import { CADENCES, DAYS, TABLE_KEYS, defaultCampaignName, firstSessionPrep, openingNote, strongStartSection, isMeetingTitle, meetingPlan, readPath, scheduleLine } from "./start";

const uuid = z.uuid();
const str = (n: number) => z.string().trim().max(n).catch("");

/** Merge fields into the campaign guide, making it on first use (same entry session zero writes). */
async function patchGuide(worldId: string, campaignId: string, patch: Record<string, string>, extra: { summary?: string } = {}): Promise<string> {
  const { supabase } = await requireUser();
  const { data: cur } = await supabase.from("entities").select("id, fields").eq("campaign_id", campaignId).eq("type", GUIDE_TYPE).is("archived_at", null).order("created_at").limit(1).maybeSingle();
  const merged = { ...((cur?.fields ?? {}) as Record<string, string>) };
  for (const [k, v] of Object.entries(patch)) if (v) merged[k] = v;
  else delete merged[k];
  if (cur) {
    const { error } = await supabase.from("entities").update({ fields: merged, ...extra }).eq("id", cur.id);
    if (error) throw new Error(error.message);
    return cur.id;
  }
  const { data, error } = await supabase
    .from("entities")
    .insert({ world_id: worldId, campaign_id: campaignId, type: GUIDE_TYPE, name: "Campaign guide", fields: merged, status: "shared", visibility: "party", ...extra })
    .select("id")
    .single();
  if (error) throw new Error(error.message);
  return data.id;
}

/**
 * The start situation is DM-only (it can hold secrets of the opening scene), so it lives in the
 * guide's entity_secrets row, never in the party-visible fields the player wiki returns.
 */
async function saveStartSituation(worldId: string, campaignId: string, text: string) {
  const id = await patchGuide(worldId, campaignId, {});
  const { supabase } = await requireUser();
  const { data: cur } = await supabase.from("entity_secrets").select("body").eq("entity_id", id).maybeSingle();
  const body = (cur?.body ?? {}) as { md?: string; fields?: Record<string, string> };
  const fields = { ...(body.fields ?? {}) };
  if (text) fields.start_situation = text;
  else delete fields.start_situation;
  const { error } = await supabase.from("entity_secrets").upsert({ entity_id: id, world_id: worldId, body: { ...body, md: body.md ?? "", fields } });
  if (error) throw new Error(error.message);
}

/** The world's game system lives on its "World rules" entry (fields.system); make that entry if needed. */
async function setWorldSystem(worldId: string, system: string) {
  if (!PACKS.some((p) => p.id === system)) return;
  const { supabase } = await requireUser();
  const { data: cur } = await supabase.from("entities").select("id, fields").eq("world_id", worldId).eq("type", "setting").is("archived_at", null).order("created_at").limit(1).maybeSingle();
  if (cur) {
    const fields = { ...((cur.fields ?? {}) as Record<string, string>), system };
    await supabase.from("entities").update({ fields }).eq("id", cur.id);
  } else {
    await supabase.from("entities").insert({ world_id: worldId, type: "setting", name: "World rules", fields: { system } });
  }
}

/**
 * Start a campaign, step 1 (Stage 9): the housekeeping. Name, world (this one, another, or a new
 * one), system, when you play, and who builds it with you. Then the flow for that path opens.
 */
export async function startCampaign(form: FormData) {
  const here = uuid.parse(form.get("worldId"));
  const pick = String(form.get("world") ?? here);
  const typed = str(120).parse(form.get("name"));
  const path = readPath(form.get("path")) ?? "table";
  const { supabase } = await requireUser();
  let worldId = here;
  let name = typed;
  if (pick === "new") {
    const worldName = str(120).parse(form.get("newWorld")) || (typed ? `${typed} world` : "New world");
    // Naming is optional (Carter, card #334): a blank name becomes "New <world> campaign".
    name ||= defaultCampaignName(worldName);
    const { data, error } = await supabase.from("worlds").insert({ name: worldName }).select("id").single();
    if (error) throw new Error(error.message);
    worldId = data.id;
  } else {
    worldId = uuid.parse(pick);
    if (!name) {
      const { data: w } = await supabase.from("worlds").select("name").eq("id", worldId).single();
      name = defaultCampaignName(w?.name ?? "");
    }
  }
  const { data: campaign, error } = await supabase.from("campaigns").insert({ world_id: worldId, name }).select("id").single();
  if (error) throw new Error(error.message);
  await setWorldSystem(worldId, String(form.get("system") ?? ""));
  const day = String(form.get("play_day") ?? "");
  const cadence = String(form.get("cadence") ?? "");
  const time = String(form.get("play_time") ?? "");
  const when = {
    play_day: DAYS.find((d) => d === day) ?? "",
    play_time: /^\d{2}:\d{2}$/.test(time) ? time : "",
    cadence: CADENCES.find((c) => c.key === cadence)?.key ?? "",
  };
  // "schedule" is the line the player guide and the session-zero guide form show.
  await patchGuide(worldId, campaign.id, { ...when, schedule: scheduleLine(when), start_path: path });
  // Only this world's pages and the worlds list: the switcher lives in the world layout.
  revalidatePath(`/w/${worldId}`, "layout");
  revalidatePath("/worlds");
  redirect(`/w/${worldId}/c/${campaign.id}/start`);
}

/** Switch between Just me and With my players later. */
export async function setStartPath(form: FormData) {
  const worldId = uuid.parse(form.get("worldId"));
  const campaignId = uuid.parse(form.get("campaignId"));
  const path = readPath(form.get("path"));
  if (!path) return;
  await patchGuide(worldId, campaignId, { start_path: path });
  revalidatePath(`/w/${worldId}/c/${campaignId}/start`);
}

/**
 * Auto-save from the start page (Carter, card #334: no Save buttons). The pitch goes on the
 * campaign and its guide (the player guide reads the guide), the start situation on the guide,
 * so it's still there when you come back, and the name on the campaign.
 */
export async function saveStartText(input: { worldId: string; campaignId: string; key: "pitch" | "start" | "name" | (typeof TABLE_KEYS)[number]; value: string }) {
  const worldId = uuid.parse(input.worldId);
  const campaignId = uuid.parse(input.campaignId);
  const { supabase } = await requireUser();
  const tableKey = TABLE_KEYS.find((k) => k === input.key);
  if (tableKey) {
    // "Your table" (usage test pick): numbers only for players and level; text for the rest.
    const raw = str(1000).parse(input.value);
    const value = tableKey === "party_size" ? (/^[1-8]$/.test(raw) ? raw : "") : tableKey === "start_level" ? (/^([1-9]|1\d|20)$/.test(raw) ? raw : "") : raw;
    await patchGuide(worldId, campaignId, { [tableKey]: value });
    revalidatePath(`/w/${worldId}/c/${campaignId}/start`);
    return;
  }
  if (input.key === "pitch") {
    const pitch = str(300).parse(input.value);
    const { error } = await supabase.from("campaigns").update({ summary: pitch }).eq("id", campaignId).eq("world_id", worldId);
    if (error) throw new Error(error.message);
    await patchGuide(worldId, campaignId, {}, { summary: pitch });
  } else if (input.key === "start") {
    await saveStartSituation(worldId, campaignId, str(4000).parse(input.value));
  } else {
    const name = str(120).parse(input.value);
    if (!name) return;
    const { error } = await supabase.from("campaigns").update({ name }).eq("id", campaignId).eq("world_id", worldId);
    if (error) throw new Error(error.message);
    // The campaign switcher in the world layout shows the name.
    revalidatePath(`/w/${worldId}`, "layout");
    return;
  }
  revalidatePath(`/w/${worldId}/c/${campaignId}/start`);
}

/**
 * Just me, last step: session 1 with the start situation as its strong start, then open its prep.
 * Reuses session 1 when it's already there, so a second tap never makes another.
 */
export async function prepFirstSession(form: FormData) {
  const worldId = uuid.parse(form.get("worldId"));
  const campaignId = uuid.parse(form.get("campaignId"));
  const start = str(4000).parse(form.get("start"));
  const { supabase } = await requireUser();
  // Keep the start situation on the start page too, so coming back never asks for it again.
  if (start) await saveStartSituation(worldId, campaignId, start);
  const { data: have } = await supabase.from("sessions").select("id, number, status, title").eq("campaign_id", campaignId).order("number");
  // The step promises session 1: reuse the first play session (never a setup meeting left over
  // from "With my players"), even when later sessions exist. Card #409 sent a campaign already
  // on session 4 to session 4 instead.
  const first = (have ?? []).find((s) => !isMeetingTitle(s.title));
  let id = first?.id;
  if (!id) {
    // The start situation becomes session 1's opening block (usage test pick, Dec 10).
    const opening = start ? await makeOpeningBlock(worldId, campaignId, start) : null;
    const { data, error } = await supabase
      .from("sessions")
      .insert({ campaign_id: campaignId, number: ((have ?? []).at(-1)?.number ?? 0) + 1, title: "Session 1", prep: firstSessionPrep(start, opening ?? undefined) as unknown as NonNullable<Json> })
      .select("id")
      .single();
    if (error) throw new Error(error.message);
    id = data.id;
  } else if (start) {
    // Session 1 already exists: add the start situation to its strong start, once, and make it
    // the opening block when tonight has no blocks yet.
    const { data: row } = await supabase.from("sessions").select("prep").eq("id", id).single();
    const prep = readPrep(row?.prep);
    // readPrep always has the Strong start step; this guards an odd saved sheet.
    let strong = prep.sections.find((x) => x.key === "strong_start");
    if (!strong) prep.sections.push((strong = strongStartSection()));
    if (!strong.items.some((i) => i.text === start || i.text.endsWith(`): ${start}`))) {
      const opening = prep.blocks?.order.length ? null : await makeOpeningBlock(worldId, campaignId, start);
      strong.items.push({ id: newId(), text: openingNote(start, opening ?? undefined), done: false });
      await patchPrep(id, opening ? { sections: prep.sections, blocks: { ...(prep.blocks ?? { spares: [] }), order: [opening.id] } } : { sections: prep.sections });
    }
  }
  revalidatePath(`/w/${worldId}`, "layout");
  redirect(`/w/${worldId}/c/${campaignId}/s/${id}`);
}

/**
 * With my players: put the first meeting on the session list. One meeting in two parts by default,
 * or two meetings. Sessions already made by this step (or the setup wizard) are reused.
 */
export async function planMeeting(form: FormData) {
  const worldId = uuid.parse(form.get("worldId"));
  const campaignId = uuid.parse(form.get("campaignId"));
  const split = form.get("split") === "two";
  const { supabase } = await requireUser();
  const { data: have } = await supabase.from("sessions").select("id, number, title").eq("campaign_id", campaignId).order("number");
  const titles = new Set((have ?? []).map((s) => s.title));
  let number = (have ?? []).at(-1)?.number ?? 0;
  const rows = meetingPlan(split)
    .filter((p) => !titles.has(p.title))
    .map((p) => ({ campaign_id: campaignId, number: ++number, title: p.title, prep: p.prep }));
  if (rows.length) {
    const { error } = await supabase.from("sessions").insert(rows);
    if (error) throw new Error(error.message);
  }
  await patchGuide(worldId, campaignId, { meeting: split ? "two" : "one" });
  revalidatePath(`/w/${worldId}`, "layout");
}

/** An invite link from the start page: 14 days, any number of players. Same table as Players → Invite. */
export async function startInvite(form: FormData) {
  const worldId = uuid.parse(form.get("worldId"));
  const campaignId = uuid.parse(form.get("campaignId"));
  const { supabase } = await requireUser();
  const { error } = await supabase.from("campaign_invites").insert({
    campaign_id: campaignId,
    label: "Start a campaign",
    expires_at: new Date(Date.now() + 14 * 86_400_000).toISOString(),
    max_uses: null,
  });
  if (error) throw new Error(error.message);
  revalidatePath(`/w/${worldId}/c/${campaignId}/start`);
  revalidatePath(`/w/${worldId}/c/${campaignId}/players`);
}
