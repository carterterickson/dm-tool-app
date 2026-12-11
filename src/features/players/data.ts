import "server-only";
import { cookies } from "next/headers";
import { cache } from "react";
import { requireUser } from "@/features/worlds/data";
import { readFeatures } from "@/features/maps/world";
import { readStats, sheetDefaults, withDefaults } from "./aids";
import { fieldsOf } from "./wiki";

/** Campaigns I play in (not DM), with world names. */
export async function myTables() {
  const { supabase, user } = await requireUser();
  const { data, error } = await supabase
    .from("campaign_members")
    .select("campaign_id, role, campaign:campaigns(id, name, archived_at, world:worlds(id, name, owner_id))")
    .eq("user_id", user.id)
    .in("role", ["player", "viewer"]);
  if (error) throw new Error(error.message);
  return data.flatMap((m) =>
    m.campaign && !m.campaign.archived_at
      ? [{ id: m.campaign.id, name: m.campaign.name, worldName: m.campaign.world?.name ?? "" }]
      : [],
  );
}

/** Cookie that holds the player id the DM is previewing as. Scoped to /play/<campaign>, so DM pages never see it. */
export const PREVIEW_COOKIE = "dmt-preview";
/**
 * "A new player": previewing as someone in the party with no character and nothing shared with them
 * alone (Carter, Dec 8: Preview had to work before anyone has joined). Not a real user, so it only
 * ever sees party-wide things; player_wiki allows any id for the campaign's DM.
 */
export const NEW_PLAYER = "00000000-0000-0000-0000-000000000000";
export const NEW_PLAYER_LABEL = "A new player";

export type PreviewInfo = {
  userId: string;
  /** "Brannoc Ashby (Sam)". */
  label: string;
  /** Everyone the DM can switch to. */
  people: { userId: string; label: string }[];
  /** Previewing as a character nobody plays yet (Carter, on #390): its sheet shows as "my character". */
  pcId?: string;
};

/** Preview id for a character with no player: "pc:<entity id>". */
export const pcPreviewId = (entityId: string) => `pc:${entityId}`;
const PC_RE = /^pc:([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i;

const rosterLabel = (r: { display_name: string; pcs: { name: string }[] }) => {
  const pcs = r.pcs.map((p) => p.name).join(", ");
  const who = r.display_name || "Player";
  return pcs ? `${pcs} (${who})` : who;
};

/**
 * One campaign as a player sees it. Null when I'm neither a member nor its DM.
 * When the DM previews as a player (choice A, Dec 7), `userId` is that player and `preview` says so;
 * the previewed id is only honored for the campaign's own DM and a real member of the campaign.
 */
export const playerCampaign = cache(async (campaignId: string) => {
  const { supabase, user } = await requireUser();
  const { data: campaign } = await supabase
    .from("campaigns")
    .select("id, name, current_place_id, world:worlds(id, name, owner_id)")
    .eq("id", campaignId)
    .maybeSingle();
  if (!campaign?.world) return null;
  const isDm = campaign.world.owner_id === user.id;
  let preview: PreviewInfo | null = null;
  const asked = isDm ? (await cookies()).get(PREVIEW_COOKIE)?.value : undefined;
  if (asked && (uuidRe.test(asked) || PC_RE.test(asked))) {
    const [{ data: people }, open] = await Promise.all([supabase.rpc("campaign_roster", { p_campaign: campaignId }), unplayedPcs(campaignId)]);
    const rows = (people ?? []).filter((r) => (r.role === "player" || r.role === "viewer") && r.user_id !== user.id);
    const me = rows.find((r) => r.user_id === asked);
    const pc = open.find((x) => pcPreviewId(x.id) === asked);
    const choices = [
      ...open.map((x) => ({ userId: pcPreviewId(x.id), label: `${x.name} (no player yet)` })),
      { userId: NEW_PLAYER, label: NEW_PLAYER_LABEL },
      ...rows.map((r) => ({ userId: r.user_id, label: rosterLabel(r) })),
    ];
    if (me) preview = { userId: me.user_id, label: rosterLabel(me), people: choices };
    else if (asked === NEW_PLAYER) preview = { userId: NEW_PLAYER, label: NEW_PLAYER_LABEL, people: choices };
    // Nobody plays this character, so the preview is a party member with no private shares, holding its sheet.
    else if (pc) preview = { userId: NEW_PLAYER, label: pc.name, people: choices, pcId: pc.id };
  }
  return {
    id: campaign.id,
    name: campaign.name,
    currentPlaceId: campaign.current_place_id ?? null,
    worldId: campaign.world.id,
    worldName: campaign.world.name,
    isDm,
    userId: preview?.userId ?? user.id,
    preview,
  };
});

/** The campaign's characters that no player is linked to yet (the DM can preview as one). */
export async function unplayedPcs(campaignId: string): Promise<{ id: string; name: string }[]> {
  const { supabase } = await requireUser();
  const [{ data: pcs }, { data: links }] = await Promise.all([
    supabase.from("entities").select("id, name").eq("campaign_id", campaignId).eq("type", "pc").is("archived_at", null).order("name"),
    supabase.from("pc_players").select("entity_id").eq("campaign_id", campaignId),
  ]);
  const taken = new Set((links ?? []).map((l) => l.entity_id));
  return (pcs ?? []).filter((p) => !taken.has(p.id));
}

const uuidRe = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The player the DM is previewing as on this campaign, or null for a normal visit. */
export async function previewing(campaignId: string): Promise<string | null> {
  return (await playerCampaign(campaignId).catch(() => null))?.preview?.userId ?? null;
}

/** Server actions on player pages call this first: a DM's preview never saves anything. */
export async function refuseInPreview(campaignId: string) {
  if (await previewing(campaignId)) throw new Error("This is a preview. Nothing is saved.");
}

export async function wiki(campaignId: string, asUser?: string) {
  const { supabase } = await requireUser();
  const as = asUser ?? (await previewing(campaignId));
  const { data, error } = await supabase.rpc("player_wiki", { p_campaign: campaignId, ...(as ? { p_as: as } : {}) });
  if (error) throw new Error(error.message);
  return data;
}

export async function roster(campaignId: string) {
  const { supabase } = await requireUser();
  const { data, error } = await supabase.rpc("campaign_roster", { p_campaign: campaignId });
  if (error) throw new Error(error.message);
  return data;
}

export async function playedSessions(campaignId: string) {
  const { supabase } = await requireUser();
  const { data, error } = await supabase.rpc("player_sessions", { p_campaign: campaignId });
  if (error) throw new Error(error.message);
  return data;
}

export type SheetView = {
  entityId: string;
  name: string;
  /** Who sees this PC's page: the party, only its player (they hid it), or the DM alone. */
  privacy: "party" | "hidden" | "dm";
  summary: string;
  portrait_url: string;
  ddb_url: string;
  backstory: string;
  stats: ReturnType<typeof readStats>;
  /** The full D&D 5e (2024) sheet, when the player has saved one (card #493). */
  dnd5e?: unknown;
  want: string;
  fear: string;
  voice: string;
  features: string;
  spells: string[];
};

/** My PCs in a campaign with their sheets (empty sheet if not written yet). */
export async function mySheets(campaignId: string, asUserArg?: string): Promise<SheetView[]> {
  const { supabase, user } = await requireUser();
  const asUser = asUserArg ?? (await previewing(campaignId)) ?? undefined;
  const pcId = asUserArg ? undefined : (await playerCampaign(campaignId).catch(() => null))?.preview?.pcId;
  const { data: links, error } = pcId
    ? { data: [{ entity_id: pcId }], error: null }
    : await supabase.from("pc_players").select("entity_id").eq("campaign_id", campaignId).eq("user_id", asUser ?? user.id);
  if (error) throw new Error(error.message);
  const ids = links.map((l) => l.entity_id);
  if (!ids.length) return [];
  const [{ data: sheets }, { data: pcs }] = await Promise.all([
    supabase.from("pc_sheets").select("*").in("entity_id", ids),
    supabase.from("entities").select("id, name, summary, fields, visibility").in("id", ids),
  ]);
  const wikiRows = pcs?.length ? pcs : (await wiki(campaignId, asUser)).filter((r) => ids.includes(r.id));
  // A PC page the DM keeps hidden still belongs to its player: take its name from the roster,
  // which every member may read, so Home and the sheet never say "Your character" (usage test, Dec 10).
  const missing = ids.some((id) => !wikiRows.some((x) => x.id === id));
  const rosterNames = new Map<string, string>();
  if (missing)
    for (const r of await roster(campaignId).catch(() => []))
      for (const pc of (r.pcs ?? []) as { id: string; name: string }[]) rosterNames.set(pc.id, pc.name);
  return ids.map((id) => {
    const s = sheets?.find((x) => x.entity_id === id);
    const e = wikiRows.find((x) => x.id === id);
    return {
      entityId: id,
      name: e?.name ?? rosterNames.get(id) ?? "Your character",
      privacy: pagePrivacy(pcs?.find((x) => x.id === id)?.visibility),
      summary: e?.summary ?? "",
      portrait_url: s?.portrait_url ?? "",
      ddb_url: s?.ddb_url ?? "",
      backstory: s?.backstory ?? "",
      stats: withDefaults(readStats(s?.stats), sheetDefaults(fieldsOf(e?.fields ?? null), e?.summary ?? "")),
      dnd5e: (s?.stats as Record<string, unknown> | null)?.dnd5e ?? null,
      want: s?.want ?? "",
      fear: s?.fear ?? "",
      voice: s?.voice ?? "",
      features: s?.features ?? "",
      spells: s?.spells ?? [],
    };
  });
}

export async function journals(campaignId: string) {
  const { supabase } = await requireUser();
  const as = await previewing(campaignId);
  const { data, error } = await supabase
    .from("player_journals")
    .select("id, user_id, title, body, privacy, created_at, updated_at")
    .eq("campaign_id", campaignId)
    .order("created_at", { ascending: false })
    .limit(200);
  if (error) throw new Error(error.message);
  // Preview: the DM sees what that player sees, minus their private entries (which stay private).
  return as ? data.filter((j) => j.user_id === as || j.privacy === "party") : data;
}

export async function partyNotes(campaignId: string) {
  const { supabase } = await requireUser();
  const { data } = await supabase.from("party_notes").select("inventory, notes, updated_at").eq("campaign_id", campaignId).maybeSingle();
  return data ?? { inventory: "", notes: "", updated_at: null };
}

export async function myNudges(campaignId: string) {
  const { supabase, user } = await requireUser();
  const as = await previewing(campaignId);
  const { data } = await supabase
    .from("player_nudges")
    .select("id, text, created_at, seen_at")
    .eq("campaign_id", campaignId)
    .eq("user_id", as ?? user.id)
    .order("created_at", { ascending: false })
    .limit(20);
  return data ?? [];
}

/** SRD spell one-liners for a player's spell list (T-10.06.02). */
export async function spellLines(names: string[]) {
  if (!names.length) return [];
  const { supabase } = await requireUser();
  const { data } = await supabase
    .from("compendium_entries")
    .select("name, summary, body_text, level")
    .eq("kind", "spell")
    .in("name", names.slice(0, 60));
  return names.map((n) => {
    const hit = data?.find((d) => d.name.toLowerCase() === n.toLowerCase());
    return { name: n, level: hit?.level ?? null, line: hit ? firstSentence(hit.body_text) || hit.summary : "" };
  });
}

function firstSentence(text: string) {
  const m = text.replace(/\s+/g, " ").trim().match(/^(.{20,220}?[.!?])(\s|$)/);
  return m ? m[1] : text.slice(0, 200);
}

/** Everything the DM's Players page needs. */
export async function dmPlayersPage(campaignId: string) {
  const { supabase } = await requireUser();
  const { data: camp } = await supabase.from("campaigns").select("world_id").eq("id", campaignId).single();
  const [invites, people, pcs, notes, dmNotes, nudges, settings, js, lore, states] = await Promise.all([
    supabase.from("campaign_invites").select("*").eq("campaign_id", campaignId).order("created_at", { ascending: false }),
    roster(campaignId),
    supabase.from("entities").select("id, name, summary, status").eq("campaign_id", campaignId).eq("type", "pc").is("archived_at", null).order("name"),
    supabase.from("pc_players").select("entity_id, user_id").eq("campaign_id", campaignId),
    supabase.from("player_dm_notes").select("user_id, note").eq("campaign_id", campaignId),
    supabase.from("player_nudges").select("id, user_id, text, created_at, seen_at").eq("campaign_id", campaignId).order("created_at", { ascending: false }).limit(30),
    supabase.from("player_settings").select("sync_stats").eq("campaign_id", campaignId).maybeSingle(),
    journals(campaignId),
    supabase
      .from("entities")
      .select("id, name, type, visibility, campaign_id")
      .eq("world_id", camp?.world_id ?? "")
      .is("archived_at", null)
      .neq("type", "inbox")
      .or(`campaign_id.is.null,campaign_id.eq.${campaignId}`)
      .order("type")
      .order("name")
      .limit(500),
    supabase.from("entity_campaign_state").select("entity_id, tier, revealed").eq("campaign_id", campaignId),
  ]);
  const stateById = new Map((states.data ?? []).map((s) => [s.entity_id, s]));
  return {
    invites: invites.data ?? [],
    people: people.filter((p) => p.role === "player" || p.role === "viewer"),
    pcs: pcs.data ?? [],
    links: notes.data ?? [],
    dmNotes: dmNotes.data ?? [],
    nudges: nudges.data ?? [],
    syncStats: settings.data?.sync_stats ?? true,
    journals: js,
    now: Date.now(),
    reveal: (lore.data ?? []).map((e) => {
      const st = stateById.get(e.id);
      // Mirrors player_wiki(): hidden wins; otherwise shown when party-visible or revealed here.
      const t = st?.tier ?? "full";
      const shown = t !== "hidden" && (e.visibility === "party" || e.visibility === "public" || Boolean(st?.revealed));
      const tier = shown ? t : "hidden";
      return { id: e.id, name: e.name, type: e.type, visibility: e.visibility, tier };
    }),
  };
}

const HOUR = 3600;

/** Handouts revealed to me (party-wide and just-for-me), with signed URLs (F-10.03.02). */
export async function myHandouts(campaignId: string) {
  const { supabase } = await requireUser();
  const as = await previewing(campaignId);
  const { data, error } = as ? await previewHandouts(campaignId, as) : await supabase.rpc("player_handouts", { p_campaign: campaignId });
  if (error) throw new Error(error.message);
  const rows = (data ?? []).sort((a, b) => b.revealed_at.localeCompare(a.revealed_at));
  const paths = [...new Set(rows.flatMap((r) => [r.path, r.thumb_path ?? ""]).filter(Boolean))];
  const { data: signed } = paths.length ? await supabase.storage.from("assets").createSignedUrls(paths, HOUR) : { data: [] };
  const url = new Map((signed ?? []).flatMap((s) => (s.signedUrl && s.path ? [[s.path, s.signedUrl] as [string, string]] : [])));
  return rows.map((r) => ({
    id: r.asset_id,
    name: r.name,
    kind: r.kind,
    caption: r.caption,
    justForMe: r.just_for_me,
    revealedAt: r.revealed_at,
    url: url.get(r.path) ?? null,
    thumbUrl: (r.thumb_path && url.get(r.thumb_path)) || url.get(r.path) || null,
  }));
}
/**
 * Written handouts given to my phone (usage test pick: one Give to row), newest first. Empty until
 * migration 20261211020000_letter_reveals.sql is applied, and in a DM preview.
 */
export async function myLetters(campaignId: string) {
  const { supabase } = await requireUser();
  if (await previewing(campaignId)) return [];
  const { data, error } = await supabase.rpc("player_letters", { p_campaign: campaignId });
  if (error) return [];
  const rows = (data ?? []).sort((a, b) => b.revealed_at.localeCompare(a.revealed_at));
  const paths = [...new Set(rows.flatMap((r) => (r.image_path ? [r.image_path] : [])))];
  const { data: signed } = paths.length ? await supabase.storage.from("assets").createSignedUrls(paths, HOUR) : { data: [] };
  const url = new Map((signed ?? []).flatMap((s) => (s.signedUrl && s.path ? [[s.path, s.signedUrl] as [string, string]] : [])));
  return rows.map((r) => ({ id: r.handout_id, title: r.title, style: r.style, body: r.body, image: (r.image_path && url.get(r.image_path)) || null, justForMe: r.just_for_me, revealedAt: r.revealed_at }));
}
export type LetterView = Awaited<ReturnType<typeof myLetters>>[number];

/** The DM previewing as a player: the same rows player_handouts() gives that player (party-wide + just for them). */
async function previewHandouts(campaignId: string, as: string) {
  const { supabase } = await requireUser();
  const { data, error } = await supabase
    .from("handout_reveals")
    .select("asset_id, user_id, caption, revealed_at")
    .eq("campaign_id", campaignId)
    .or(`user_id.is.null,user_id.eq.${as}`)
    .order("revealed_at", { ascending: false });
  if (error) return { data: null, error };
  const ids = [...new Set((data ?? []).map((r) => r.asset_id))];
  const { data: assets } = ids.length ? await supabase.from("assets").select("id, name, kind, path, thumb_path").in("id", ids) : { data: [] };
  const byId = new Map((assets ?? []).map((a) => [a.id, a]));
  const seen = new Set<string>();
  const rows = (data ?? []).flatMap((r) => {
    const a = byId.get(r.asset_id);
    if (!a || seen.has(r.asset_id)) return [];
    seen.add(r.asset_id);
    return [{ asset_id: r.asset_id, name: a.name, kind: a.kind, path: a.path, thumb_path: a.thumb_path, caption: r.caption, just_for_me: r.user_id !== null, revealed_at: r.revealed_at }];
  });
  return { data: rows, error: null };
}
export type HandoutView = Awaited<ReturnType<typeof myHandouts>>[number];

/** Recaps the DM shared, newest first (F-10.03.01). */
export async function sharedRecaps(campaignId: string) {
  const sessions = await playedSessions(campaignId);
  return sessions.filter((s) => s.recap.trim()).map((s) => ({ number: s.number, title: s.title, playDate: s.play_date, recap: s.recap }));
}

/** The DM's handout picker: shareable files in the world and what is already revealed here. */
export async function dmHandouts(campaignId: string) {
  const { supabase } = await requireUser();
  const { data: camp } = await supabase.from("campaigns").select("world_id").eq("id", campaignId).single();
  const [assets, reveals] = await Promise.all([
    supabase
      .from("assets")
      .select("id, name, kind")
      .eq("world_id", camp?.world_id ?? "")
      .in("kind", ["image", "pdf"])
      .order("created_at", { ascending: false })
      .limit(300),
    supabase.from("handout_reveals").select("id, asset_id, user_id, caption, revealed_at").eq("campaign_id", campaignId).order("revealed_at", { ascending: false }),
  ]);
  return { assets: assets.data ?? [], reveals: reveals.data ?? [] };
}

/** What the table showed last, so a phone that opens mid-session catches up (F-10.09). */
export async function tableLive(campaignId: string) {
  const { supabase } = await requireUser();
  const { data } = await supabase.from("table_live").select("scene, initiative, frame").eq("campaign_id", campaignId).maybeSingle();
  const frame = data?.frame as { path?: unknown; frame?: unknown } | undefined;
  let frameUrl: string | null = null;
  if (frame && typeof frame.path === "string") {
    const { data: s } = await supabase.storage.from("table").createSignedUrl(frame.path, HOUR);
    frameUrl = s?.signedUrl ? `${s.signedUrl}&v=${String(frame.frame ?? 0)}` : null;
  }
  return { scene: data?.scene ?? null, initiative: data?.initiative ?? null, frame: data?.frame ?? null, frameUrl };
}

/** World maps the DM shared with this table, with party-safe features and a signed picture (T-10.02.04). */
export async function playerMaps(campaignId: string) {
  const { supabase } = await requireUser();
  const { data, error } = await supabase.rpc("player_maps", { p_campaign: campaignId });
  if (error) throw new Error(error.message);
  const rows = data ?? [];
  const paths = [...new Set(rows.flatMap((r) => (r.path ? [r.path] : [])))];
  const { data: signed } = paths.length ? await supabase.storage.from("assets").createSignedUrls(paths, HOUR) : { data: [] };
  const url = new Map((signed ?? []).flatMap((s) => (s.signedUrl && s.path ? [[s.path, s.signedUrl] as [string, string]] : [])));
  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    url: r.path ? (url.get(r.path) ?? null) : null,
    width: r.width ?? 2000,
    height: r.height ?? 1500,
    features: readFeatures(r.features),
  }));
}
export type PlayerMap = Awaited<ReturnType<typeof playerMaps>>[number];

/** World maps in the campaign's world and which ones players may browse. */
export async function dmMapShares(campaignId: string) {
  const { supabase } = await requireUser();
  const { data: camp } = await supabase.from("campaigns").select("world_id").eq("id", campaignId).single();
  const [maps, shared] = await Promise.all([
    supabase.from("maps").select("id, name").eq("world_id", camp?.world_id ?? "").eq("kind", "world").order("name").limit(200),
    supabase.from("map_reveals").select("map_id").eq("campaign_id", campaignId),
  ]);
  const on = new Set((shared.data ?? []).map((r) => r.map_id));
  return (maps.data ?? []).map((m) => ({ id: m.id, name: m.name, shared: on.has(m.id) }));
}

/**
 * The portrait of one wiki entry as this player may see it, signed for an hour (Dec 7 facelift).
 * Players go through player_portraits(), which only returns entries whose look they know; the DM
 * (also while previewing) reads the link directly, and a name-only entry never shows one.
 */
export async function playerPortrait(campaignId: string, entityId: string, tier: string): Promise<{ url: string; focusY: number | null } | null> {
  if (tier === "name") return null;
  const { supabase } = await requireUser();
  const camp = await playerCampaign(campaignId).catch(() => null);
  let path: string | null = null;
  let focusY: number | null = null;
  if (camp?.isDm) {
    const { data: link } = await supabase.from("asset_links").select("asset_id").eq("entity_id", entityId).eq("role", "portrait").limit(1).maybeSingle();
    const { data: asset } = link ? await supabase.from("assets").select("path").eq("id", link.asset_id).maybeSingle() : { data: null };
    path = asset?.path ?? null;
    // The DM's framing from the crop panel (card #423); read on its own so an older database still shows the picture.
    if (link && path) focusY = (await supabase.from("assets").select("focus_y").eq("id", link.asset_id).maybeSingle()).data?.focus_y ?? null;
  } else {
    const { data } = await supabase.rpc("player_portraits", { p_campaign: campaignId });
    const row = (data ?? []).find((r) => r.entity_id === entityId);
    path = row?.path ?? null;
    focusY = row?.focus_y ?? null;
  }
  if (!path) return null;
  const { data: signed } = await supabase.storage.from("assets").createSignedUrls([path], HOUR);
  const url = signed?.[0]?.signedUrl;
  return url ? { url, focusY } : null;
}

/** A row the player can't read at all is one the DM keeps to themselves. */
function pagePrivacy(v: string | undefined): SheetView["privacy"] {
  return v === "party" || v === "public" ? "party" : v === "players" ? "hidden" : "dm";
}
