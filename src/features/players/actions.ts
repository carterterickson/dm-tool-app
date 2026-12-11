"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireUser } from "@/features/worlds/data";
import { createClient } from "@/lib/supabase/server";
import { safeNext } from "@/lib/safe-next";
import { previewing as previewingAny, refuseInPreview } from "./data";
import { QUICK_NOTE, SAVE_ABILITIES, SAVE_NOTES_MAX, SAVES_LINE_MAX, formatSaves } from "./aids";
import { derive, legacyStats, readSheet } from "./sheet5e/derive";
import { playHref } from "./wiki";

const uuid = z.uuid();
const str = (v: FormDataEntryValue | null, max: number) => String(v ?? "").trim().slice(0, max);
const dmPath = (worldId: string, campaignId: string) => `/w/${worldId}/c/${campaignId}/players`;

function fail(message: string): never {
  throw new Error(message);
}

// ---- DM side -------------------------------------------------------------------------

/** New invite link (T-10.01.01). */
export async function createInvite(form: FormData) {
  const worldId = uuid.parse(form.get("worldId"));
  const campaignId = uuid.parse(form.get("campaignId"));
  const days = z.coerce.number().int().min(1).max(60).catch(14).parse(form.get("days"));
  const maxUses = z.coerce.number().int().min(1).max(100).nullable().catch(null).parse(form.get("maxUses") || null);
  const { supabase } = await requireUser();
  const { error } = await supabase.from("campaign_invites").insert({
    campaign_id: campaignId,
    label: str(form.get("label"), 80),
    expires_at: new Date(Date.now() + days * 86_400_000).toISOString(),
    max_uses: maxUses,
  });
  if (error) fail(error.message);
  revalidatePath(dmPath(worldId, campaignId));
}

export async function revokeInvite(form: FormData) {
  const worldId = uuid.parse(form.get("worldId"));
  const campaignId = uuid.parse(form.get("campaignId"));
  const { supabase } = await requireUser();
  const { error } = await supabase
    .from("campaign_invites")
    .update({ revoked_at: new Date().toISOString() })
    .eq("id", uuid.parse(form.get("id")));
  if (error) fail(error.message);
  revalidatePath(dmPath(worldId, campaignId));
}

/** Link a PC to a player, or move it to another player (T-10.01.03, T-10.01.04). Empty user unlinks. */
export async function linkPc(form: FormData) {
  const worldId = uuid.parse(form.get("worldId"));
  const campaignId = uuid.parse(form.get("campaignId"));
  const entityId = uuid.parse(form.get("entityId"));
  const userId = String(form.get("userId") ?? "");
  const { supabase } = await requireUser();
  const { error } = userId
    ? await supabase.from("pc_players").upsert({ entity_id: entityId, campaign_id: campaignId, user_id: uuid.parse(userId) })
    : await supabase.from("pc_players").delete().eq("entity_id", entityId);
  if (error) fail(error.message);
  revalidatePath(dmPath(worldId, campaignId));
}

/** Remove a player from the campaign; their PCs stay, unlinked (T-10.01.04). */
export async function removePlayer(form: FormData) {
  const worldId = uuid.parse(form.get("worldId"));
  const campaignId = uuid.parse(form.get("campaignId"));
  const userId = uuid.parse(form.get("userId"));
  const { supabase } = await requireUser();
  await supabase.from("pc_players").delete().eq("campaign_id", campaignId).eq("user_id", userId);
  const { error } = await supabase
    .from("campaign_members")
    .delete()
    .eq("campaign_id", campaignId)
    .eq("user_id", userId)
    .in("role", ["player", "viewer"]);
  if (error) fail(error.message);
  revalidatePath(dmPath(worldId, campaignId));
}

/** Private nudge to one player's phone (T-10.06.04). */
export async function sendNudge(form: FormData) {
  const worldId = uuid.parse(form.get("worldId"));
  const campaignId = uuid.parse(form.get("campaignId"));
  const text = str(form.get("text"), 500);
  if (!text) return;
  const { supabase } = await requireUser();
  const { error } = await supabase
    .from("player_nudges")
    .insert({ campaign_id: campaignId, user_id: uuid.parse(form.get("userId")), text });
  if (error) fail(error.message);
  revalidatePath(dmPath(worldId, campaignId));
}

/** The DM's note on what helps a player engage (T-10.06.06). */
export async function saveDmNote(form: FormData) {
  const worldId = uuid.parse(form.get("worldId"));
  const campaignId = uuid.parse(form.get("campaignId"));
  const { supabase } = await requireUser();
  const { error } = await supabase.from("player_dm_notes").upsert({
    campaign_id: campaignId,
    user_id: uuid.parse(form.get("userId")),
    note: str(form.get("note"), 4000),
    updated_at: new Date().toISOString(),
  });
  if (error) fail(error.message);
  revalidatePath(dmPath(worldId, campaignId));
}

export async function setSyncStats(form: FormData) {
  const worldId = uuid.parse(form.get("worldId"));
  const campaignId = uuid.parse(form.get("campaignId"));
  const { supabase } = await requireUser();
  const { error } = await supabase
    .from("player_settings")
    .upsert({ campaign_id: campaignId, sync_stats: form.get("sync") === "on", updated_at: new Date().toISOString() });
  if (error) fail(error.message);
  revalidatePath(dmPath(worldId, campaignId));
}

/** Reveal tier for one entity in one campaign (T-10.02.02). */
export async function setReveal(form: FormData) {
  const worldId = uuid.parse(form.get("worldId"));
  const campaignId = uuid.parse(form.get("campaignId"));
  const tier = z.enum(["hidden", "name", "partial", "full"]).parse(form.get("tier"));
  const { supabase } = await requireUser();
  const { error } = await supabase.rpc("set_reveal", {
    p_entity: uuid.parse(form.get("entityId")),
    p_campaign: campaignId,
    p_tier: tier,
  });
  if (error) fail(error.message);
  revalidatePath(dmPath(worldId, campaignId));
}

// ---- Player side ---------------------------------------------------------------------

export type JoinState = { error?: string };

/** Join with an invite token, then open the player portal (T-10.01.02). */
export async function joinCampaign(_prev: JoinState, form: FormData): Promise<JoinState> {
  const token = str(form.get("token"), 80);
  const name = str(form.get("name"), 60);
  const { supabase } = await requireUser();
  const { data, error } = await supabase.rpc("join_campaign", { p_token: token, ...(name ? { p_name: name } : {}) });
  if (error || !data?.[0]) return { error: error?.message.includes("expired") ? "This invite has expired or was revoked. Ask your DM for a new link." : "Couldn't join. Try the link again." };
  redirect(playHref(data[0].campaign_id));
}

const sheetSchema = z.object({
  campaignId: uuid,
  entityId: uuid,
  portrait_url: z.union([z.url().max(500), z.literal("")]),
  ddb_url: z.union([z.url().max(500), z.literal("")]),
  art_url: z.union([z.url().max(500), z.literal("")]),
});

/** Character page saved by the player (T-10.05.01, T-10.05.02, T-12.07.01). */
export async function saveSheet(form: FormData) {
  const parsed = sheetSchema.safeParse({
    campaignId: form.get("campaignId"),
    entityId: form.get("entityId"),
    portrait_url: str(form.get("portrait_url"), 500),
    ddb_url: str(form.get("ddb_url"), 500),
    art_url: str(form.get("art_url"), 500),
  });
  if (!parsed.success) fail("Check the links: they must start with https://");
  const v = parsed.data;
  await refuseInPreview(v.campaignId);
  let stats: Record<string, unknown> = {};
  let spells: string[];
  let features = str(form.get("features"), 8000);
  if (form.has("sheet5e")) {
    // The full 5e sheet (card #493): work the numbers out again here, so what other screens read
    // (party strip, initiative, My turn) always matches the rules, whatever the browser sent.
    let raw: unknown;
    try {
      raw = JSON.parse(str(form.get("sheet5e"), 200000));
    } catch {
      fail("Couldn't read the character sheet. Reload and try again.");
    }
    const sheet = readSheet(raw);
    const d = derive(sheet);
    stats = { ...legacyStats(sheet, d), dnd5e: sheet };
    spells = [...new Set([...d.autoSpells.map((x) => x.name), ...sheet.spells.map((x) => x.name)])].slice(0, 60);
    features = d.features
      .flatMap((g) => g.items.map((f) => `${f.name}: ${f.text}`))
      .join("\n")
      .slice(0, 8000);
  } else {
    for (const k of ["class", "level", "species", "ac", "hp_max", "speed", "init", "passive", "saves"]) {
      const val = str(form.get(`s_${k}`), 80);
      if (val) stats[k] = val;
    }
    // Six save boxes (STR to CHA) become the one saves line the party strip and wiki already read.
    if (SAVE_ABILITIES.some(({ key }) => form.has(`save_${key}`))) {
      const bonus = Object.fromEntries(SAVE_ABILITIES.map(({ key }) => [key, str(form.get(`save_${key}`), 4)]));
      const notes = str(form.get("save_rest"), 1000);
      if (notes.length > SAVE_NOTES_MAX) fail(`Other save notes can be up to ${SAVE_NOTES_MAX} characters.`);
      const line = formatSaves(bonus, notes);
      if (line.length > SAVES_LINE_MAX) fail("The save bonuses and notes are too long together. Shorten the notes.");
      if (line) stats.saves = line;
      else delete stats.saves;
    }
    const slots: Record<string, string> = {};
    for (let l = 1; l <= 9; l++) {
      const val = str(form.get(`slot_${l}`), 3);
      if (/^\d{1,2}$/.test(val) && val !== "0") slots[String(l)] = val;
    }
    if (Object.keys(slots).length) stats.slots = slots;
    spells = str(form.get("spells"), 4000)
      .split(/[\n,]/)
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 60);
  }
  if (v.art_url) stats.art_url = v.art_url;
  const { supabase } = await requireUser();
  const { error } = await supabase.from("pc_sheets").upsert({
    entity_id: v.entityId,
    campaign_id: v.campaignId,
    portrait_url: v.portrait_url,
    ddb_url: v.ddb_url,
    backstory: str(form.get("backstory"), 20000),
    want: str(form.get("want"), 500),
    fear: str(form.get("fear"), 500),
    voice: str(form.get("voice"), 500),
    features,
    spells,
    stats: stats as never,
  });
  if (error) fail(error.message);
  revalidatePath(playHref(v.campaignId), "layout");
}

/** Journal entry with privacy (T-10.05.03). */
export async function saveJournal(form: FormData) {
  const campaignId = uuid.parse(form.get("campaignId"));
  await refuseInPreview(campaignId);
  const id = form.get("id") ? uuid.parse(form.get("id")) : undefined;
  const privacy = z.enum(["private", "dm", "party"]).catch("private").parse(form.get("privacy"));
  const row = { campaign_id: campaignId, title: str(form.get("title"), 200), body: str(form.get("body"), 50000), privacy, updated_at: new Date().toISOString() };
  if (!row.title && !row.body) return;
  const { supabase } = await requireUser();
  const { error } = id
    ? await supabase.from("player_journals").update(row).eq("id", id)
    : await supabase.from("player_journals").insert(row);
  if (error) fail(error.message);
  revalidatePath(playHref(campaignId, "/journal"));
  revalidatePath(playHref(campaignId));
}

export async function deleteJournal(form: FormData) {
  const campaignId = uuid.parse(form.get("campaignId"));
  await refuseInPreview(campaignId);
  const { supabase } = await requireUser();
  const { error } = await supabase.from("player_journals").delete().eq("id", uuid.parse(form.get("id")));
  if (error) fail(error.message);
  revalidatePath(playHref(campaignId, "/journal"));
}

/** Party inventory and shared notes (T-10.05.04). */
export async function savePartyNotes(form: FormData) {
  const campaignId = uuid.parse(form.get("campaignId"));
  await refuseInPreview(campaignId);
  const { supabase } = await requireUser();
  const { error } = await supabase.from("party_notes").upsert({
    campaign_id: campaignId,
    inventory: str(form.get("inventory"), 20000),
    notes: str(form.get("notes"), 20000),
    updated_at: new Date().toISOString(),
  });
  if (error) fail(error.message);
  revalidatePath(playHref(campaignId, "/party"));
}

export async function markNudgesSeen(form: FormData) {
  const campaignId = uuid.parse(form.get("campaignId"));
  await refuseInPreview(campaignId);
  const { supabase } = await requireUser();
  await supabase.rpc("mark_nudges_seen", { p_campaign: campaignId });
  revalidatePath(playHref(campaignId), "layout");
}

// ---- Sign-in -------------------------------------------------------------------------

/** "Continue with Google" (deferred to M5). Needs the Google provider switched on in Supabase. */
export async function signInWithGoogle(form: FormData) {
  const origin = (await headers()).get("origin") ?? "";
  const next = safeNext(form.get("next")?.toString());
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo: `${origin}/auth/callback?next=${encodeURIComponent(next)}` },
  });
  if (error || !data.url) redirect(`/login?error=google&next=${encodeURIComponent(next)}`);
  redirect(data.url);
}

/** Shows a handout to the party or one player, and tells them on their phone (F-10.03.02). */
export async function revealHandout(form: FormData) {
  const worldId = uuid.parse(form.get("worldId"));
  const campaignId = uuid.parse(form.get("campaignId"));
  const assetId = uuid.parse(form.get("assetId"));
  const to = String(form.get("to") ?? "party");
  const userId = to === "party" ? null : uuid.parse(to);
  const caption = str(form.get("caption"), 300);
  const { supabase } = await requireUser();
  const { error } = await supabase
    .from("handout_reveals")
    .upsert(
      { campaign_id: campaignId, asset_id: assetId, user_id: userId, caption, revealed_at: new Date().toISOString() },
      { onConflict: "campaign_id,asset_id,user_id" },
    );
  if (error) fail(error.message);
  if (userId) {
    const { data: a } = await supabase.from("assets").select("name").eq("id", assetId).single();
    await supabase.from("player_nudges").insert({ campaign_id: campaignId, user_id: userId, text: `New handout just for you: ${a?.name ?? "a handout"}. Open Handouts to see it.` });
  }
  revalidatePath(dmPath(worldId, campaignId));
  revalidatePath(`/w/${worldId}/handouts`);
}

export async function hideHandout(form: FormData) {
  const worldId = uuid.parse(form.get("worldId"));
  const campaignId = uuid.parse(form.get("campaignId"));
  const { supabase } = await requireUser();
  const { error } = await supabase.from("handout_reveals").delete().eq("id", uuid.parse(form.get("id"))).eq("campaign_id", campaignId);
  if (error) fail(error.message);
  revalidatePath(dmPath(worldId, campaignId));
  revalidatePath(`/w/${worldId}/handouts`);
}

/** Lets players browse a world map (party pins only), or stops sharing it (T-10.02.04). */
export async function shareMap(form: FormData) {
  const worldId = uuid.parse(form.get("worldId"));
  const campaignId = uuid.parse(form.get("campaignId"));
  const mapId = uuid.parse(form.get("mapId"));
  const { supabase } = await requireUser();
  const { error } =
    form.get("share") === "on"
      ? await supabase.from("map_reveals").upsert({ campaign_id: campaignId, map_id: mapId }, { onConflict: "campaign_id,map_id" })
      : await supabase.from("map_reveals").delete().eq("campaign_id", campaignId).eq("map_id", mapId);
  if (error) fail(error.message);
  revalidatePath(dmPath(worldId, campaignId));
  revalidatePath(`/w/${worldId}/maps`);
}

const liveSchema = z.object({
  hp: z.number().int().min(0).max(9999).nullable(),
  temp: z.number().int().min(0).max(999),
  uses: z.record(z.string().max(80), z.number().int().min(0).max(999)),
  slotsUsed: z.array(z.number().int().min(0).max(9)).max(9),
  hitDiceUsed: z.number().int().min(0).max(20),
  death: z.object({ ok: z.number().int().min(0).max(3), fail: z.number().int().min(0).max(3) }),
  exhaustion: z.number().int().min(0).max(6),
  inspiration: z.boolean(),
  conditions: z.array(z.string().max(30)).max(20),
  notes: z.string().max(4000),
  coins: z.object({ cp: z.number().int().min(0).max(999999), sp: z.number().int().min(0).max(999999), ep: z.number().int().min(0).max(999999), gp: z.number().int().min(0).max(999999), pp: z.number().int().min(0).max(999999) }),
});
export type LiveSheet = z.infer<typeof liveSchema>;

/**
 * My turn's live numbers (card #496): HP, temp HP, limited uses, spent slots and hit dice, death
 * saves and exhaustion. Read-modify-write on pc_sheets.stats.dnd5e, so the Character tab matches
 * and nothing else on the sheet changes. Returns a message instead of throwing: the page keeps
 * working and shows "Not saved".
 */
export async function saveLive(campaignId: string, entityId: string, live: LiveSheet, base?: unknown): Promise<{ ok: true } | { ok: false; error: string }> {
  if (!uuid.safeParse(campaignId).success || !uuid.safeParse(entityId).success) return { ok: false, error: "Bad link" };
  const parsed = liveSchema.safeParse(live);
  if (!parsed.success) return { ok: false, error: "Couldn't read those numbers" };
  try {
    await refuseInPreview(campaignId);
  } catch {
    return { ok: false, error: "Preview: not saved" };
  }
  const { supabase } = await requireUser();
  const { data: row, error: readError } = await supabase.from("pc_sheets").select("stats").eq("entity_id", entityId).eq("campaign_id", campaignId).maybeSingle();
  if (readError) return { ok: false, error: readError.message };
  const stats = (row?.stats ?? {}) as Record<string, unknown>;
  // First save from the sheet view: start from the sheet the page showed (carried over from the
  // old quick stats), so the numbers other screens read follow it too.
  const first = !stats.dnd5e;
  if (first && !base) return { ok: false, error: "Open Build and save the sheet first" };
  const sheet = readSheet({ ...readSheet(first ? base : stats.dnd5e), ...parsed.data });
  const next = first ? { ...stats, ...legacyStats(sheet, derive(sheet)), dnd5e: sheet } : { ...stats, dnd5e: sheet };
  const { error } = row
    ? await supabase.from("pc_sheets").update({ stats: next as never }).eq("entity_id", entityId).eq("campaign_id", campaignId)
    : await supabase.from("pc_sheets").insert({ entity_id: entityId, campaign_id: campaignId, stats: next as never });
  if (error) return { ok: false, error: error.message };
  revalidatePath(playHref(campaignId, "/character"));
  return { ok: true };
}

/**
 * A quick note from the character sheet (Carter, card #532): one private journal entry titled
 * "Quick note", so all of them show on the Journal page. Returns instead of throwing.
 */
export async function addQuickNote(campaignId: string, text: string): Promise<{ ok: true; id: string; at: string } | { ok: false; error: string }> {
  if (!uuid.safeParse(campaignId).success) return { ok: false, error: "Bad link" };
  const body = text.trim().slice(0, 2000);
  if (!body) return { ok: false, error: "Empty note" };
  try {
    await refuseInPreview(campaignId);
  } catch {
    return { ok: false, error: "Preview: not saved" };
  }
  const { supabase } = await requireUser();
  const { data, error } = await supabase
    .from("player_journals")
    .insert({ campaign_id: campaignId, title: QUICK_NOTE, body, privacy: "private" })
    .select("id, created_at")
    .single();
  if (error) return { ok: false, error: error.message };
  revalidatePath(playHref(campaignId, "/journal"));
  return { ok: true, id: data.id, at: data.created_at };
}

/** A player hides their own character page from the other players, or shows it again (usage test pick, Dec 10). */
export async function setMyPageHidden(campaignId: string, entityId: string, hidden: boolean): Promise<{ ok: boolean; privacy?: "party" | "hidden" | "dm"; error?: string }> {
  const ids = z.object({ c: z.uuid(), e: z.uuid() }).safeParse({ c: campaignId, e: entityId });
  if (!ids.success) return { ok: false, error: "That character couldn't be found." };
  if (await previewingAny(campaignId)) return { ok: false, error: "This is a preview. Nothing is saved." };
  const { supabase } = await requireUser();
  const { data, error } = await supabase.rpc("set_my_pc_hidden", { p_entity: entityId, p_hidden: hidden });
  if (error) return { ok: false, error: "Couldn't change who sees your page. Try again." };
  revalidatePath(`/play/${campaignId}`, "layout");
  return { ok: true, privacy: data === "hidden" ? "hidden" : data === "party" ? "party" : "dm" };
}
