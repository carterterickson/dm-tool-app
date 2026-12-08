// Turns the sample world content into database rows. Pure: ids come from the caller, so a unit
// test can check every row, link and reference without a database.

import { splitFields, TYPES, typeDef, type FieldDef } from "@/features/lore/registry";
import { readPrep, type Prep } from "@/features/sessions/prep";
import { extractMentions } from "@/lib/markdown";
import {
  CAMPAIGN_NAME, CAMPAIGN_SUMMARY, ENTITIES, HANDOUTS, MAPS, PC_SHEETS, PREP_4, RELATIONSHIPS, SESSIONS,
  type SampleEntity,
} from "./content";

export type Row = Record<string, unknown>;

/** Every picture in art/, with its size. Portraits and places become the entities' portraits. */
export const ART: Record<string, { width: number; height: number; folder: string; tags: string[] }> = Object.fromEntries([
  ...["npc-mara", "npc-orrin", "npc-ilse", "npc-pell", "npc-aldric", "npc-nix", "pc-brannoc", "pc-wren", "pc-seraphine", "pc-tamsin"].map((n) => [n, { width: 512, height: 640, folder: "Portraits", tags: ["portrait", "token", "sample"] }]),
  ...["place-brinehold", "place-lanternrock", "place-chapel", "place-manor", "place-tavern"].map((n) => [n, { width: 960, height: 600, folder: "Places", tags: ["place", "sample"] }]),
  ...["item-lantern", "item-compass", "creature-ghoul", "deity-velura", "handout-sigil"].map((n) => [n, { width: 512, height: 512, folder: "Art", tags: n === "creature-ghoul" ? ["token", "sample"] : ["sample"] }]),
  ...Object.values(MAPS).map((m) => [m.art, { width: m.width, height: m.height, folder: "Maps", tags: ["map", "sample"] }]),
]);

export type SampleIds = {
  worldId: string;
  campaignId: string;
  userId: string;
  /** Library entry ids by content ref (brine-ghoul, …). */
  library: Record<string, string>;
  /** Uploaded asset ids by art name. */
  assets: Record<string, { id: string; path: string; bytes: number }>;
  now: Date;
  uuid: () => string;
};

/** Content text with `@{ref}` replaced by real mentions. Unknown refs fall back to plain text. */
export function resolveText(text: string, names: Map<string, { id: string; name: string }>, library: Record<string, string>): string {
  return text.replace(/@\{(lib:|libid:)?([a-z0-9-]+)\}/g, (all, lib: string | undefined, ref: string) => {
    // `@{libid:ref}` is the bare link an encounter's monster line uses: `@lib:<id>`.
    if (lib === "libid:") {
      const id = library[ref];
      return id ? `@lib:${id}` : "";
    }
    if (lib) {
      const id = library[ref];
      return id ? `@[${libName(ref)}](lib:${id})` : ref;
    }
    const e = names.get(ref);
    return e ? `@[${e.name}](${e.id})` : ref;
  });
}

const libName = (ref: string) => ref.split("-").map((w) => w[0].toUpperCase() + w.slice(1)).join(" ");

/** All rows for one sample world, in insert order. Keys are table names. */
export type Batch = { table: string; rows: Row[]; update?: { id: string } };

export function buildSample(ids: SampleIds): Batch[] {
  const { worldId, campaignId, userId, now, uuid } = ids;
  const iso = (daysAgo: number, minutes = 0) => new Date(now.getTime() - daysAgo * 86_400_000 + minutes * 60_000).toISOString();

  // Every type has at least one entity: the hand-written ones, plus a filler for any type added later.
  const all: SampleEntity[] = [...ENTITIES, ...TYPES.filter((t) => !ENTITIES.some((e) => e.type === t.key)).map(filler)];
  const refs = new Map(all.map((e) => [e.ref, { id: uuid(), name: e.name }]));
  const idOf = (ref: string) => refs.get(ref)?.id ?? null;
  const text = (s: string | undefined) => resolveText(s ?? "", refs, ids.library);

  const entities: Row[] = [];
  const secrets: Row[] = [];
  const links: Row[] = [];
  for (const e of all) {
    const def = typeDef(e.type);
    const id = idOf(e.ref)!;
    const values: Record<string, string> = {};
    for (const [k, v] of Object.entries(e.fields ?? {})) {
      const f = def.fields.find((x) => x.key === k);
      values[k] = f?.kind === "link" ? (idOf(v) ?? "") : text(v);
    }
    const { open, dm } = splitFields(e.type, values);
    const md = text(e.md);
    const dmMd = text(e.dm);
    entities.push({
      id, world_id: worldId, type: e.type, name: e.name, summary: (e.summary ?? "").slice(0, 500), status: e.status ?? def.statuses[0] ?? "",
      tags: [...(e.tags ?? [])], aliases: e.aliases ?? [], parent_id: e.parent ? idOf(e.parent) : null,
      campaign_id: def.scope === "campaign" ? campaignId : null, body: { md }, fields: open,
      visibility: e.party ? "party" : "dm", created_by: userId,
    });
    secrets.push({ entity_id: id, world_id: worldId, body: { md: dmMd, fields: dm } });
    links.push(...entityLinks(id, md, dmMd, { ...open, ...dm }, def.fields).map((l) => ({ ...l, world_id: worldId })));
  }

  const campaign = { id: campaignId, world_id: worldId, name: CAMPAIGN_NAME, summary: CAMPAIGN_SUMMARY };

  // Sessions with recaps, play logs, appearances and a debrief for each played one.
  const sessions: Row[] = [];
  const events: Row[] = [];
  const appearances: Row[] = [];
  const pcs = all.filter((e) => e.type === "pc").map((e) => idOf(e.ref)!);
  for (const s of SESSIONS) {
    const sid = uuid();
    const played = s.status === "played";
    const start = played ? iso(s.daysAgo, 18 * 60) : null;
    const attendance = Object.fromEntries(pcs.map((p, i) => [p, played && s.number === 2 && i === 2 ? "absent" : played && s.number === 3 && i === 2 ? "late" : "present"]));
    // Session 4 is planned around blocks with two spares, so Run's block mode and Off script can be tested.
    const prep: Prep = s.number === 4 ? { ...prep4(text), blocks: { order: ["block-pell", "block-tide", "block-chapel"].map((r) => idOf(r)!), spares: ["block-footprints", "block-festival"].map((r) => idOf(r)!) } } : readPrep(null);
    sessions.push({
      id: sid, campaign_id: campaignId, number: s.number, title: s.title, status: s.status, play_date: iso(s.daysAgo).slice(0, 10), in_world_date: s.date,
      location_id: idOf(s.location),
      prep: { ...prep, ...(played || s.number === 4 ? { attendance: s.number === 4 ? { [pcs[2]]: "absent" } : attendance } : {}), ...(played ? { prepSeconds: 45 * 60, clock: (s.number * 2 + 1) * 1440 + 20 * 60 } : s.number === 4 ? { prepSeconds: 38 * 60 } : {}), ...(s.number === 3 ? { renown_auto: renown3(uuid(), idOf("renown")!, iso(s.daysAgo, 22 * 60 + 15)) } : {}) },
      recap: "recap" in s ? text(s.recap) : "",
      started_at: start, ended_at: played ? iso(s.daysAgo, 22 * 60) : null,
      debrief: played ? { decisions: {}, improvised: {}, world_changes: "", spotlight: Object.fromEntries(pcs.map((p) => [p, true])), seeds: "seeds" in s ? [...s.seeds] : [], end_location_id: idOf(s.location), end_date: s.date } : {},
      debriefed_at: played ? iso(s.daysAgo, 22 * 60 + 10) : null,
      // Session 3's recap is written but not shared yet, so sharing it can be tested.
      recap_shared_at: played && s.number < 3 ? iso(s.daysAgo - 1) : null,
    });
    if ("events" in s) {
      for (const ev of s.events) {
        events.push({ id: uuid(), session_id: sid, campaign_id: campaignId, kind: ev.kind, text: text(ev.text), entity_id: "entity" in ev ? idOf(ev.entity) : null, data: {}, created_at: iso(s.daysAgo, 18 * 60 + ev.min) });
      }
      for (const [ref, role] of s.appearances) appearances.push({ entity_id: idOf(ref), session_id: sid, campaign_id: campaignId, role, note: "" });
    }
  }

  // Pictures linked to entities, and the PC sheets that show them.
  const assetLinks: Row[] = [];
  for (const e of all) if (e.art && ids.assets[e.art]) assetLinks.push({ asset_id: ids.assets[e.art].id, entity_id: idOf(e.ref), world_id: worldId, role: "portrait" });
  for (const ref of ["pc-brannoc", "pc-wren", "pc-seraphine", "pc-tamsin", "npc-aldric"]) {
    const art = all.find((e) => e.ref === ref)?.art;
    if (art && ids.assets[art]) assetLinks.push({ asset_id: ids.assets[art].id, entity_id: idOf(ref), world_id: worldId, role: "token" });
  }
  const sheets: Row[] = Object.entries(PC_SHEETS).map(([ref, s]) => {
    const fields = all.find((e) => e.ref === ref)?.fields ?? {};
    return {
      entity_id: idOf(ref), campaign_id: campaignId, backstory: s.backstory, want: s.want, fear: s.fear, voice: s.voice, features: s.features ?? "", spells: s.spells ?? [],
      stats: { ac: fields.ac, hp_max: fields.hp_max, init: fields.init, passive: fields.passive, speed: fields.speed },
    };
  });

  // Maps: world map with pins, a town map under Brinehold, and a battle map with tokens and fog.
  const mapIds = { world: uuid(), town: uuid(), chapel: uuid() };
  const pins = MAPS.world.pins.map((p, i) => ({
    id: `pin-${i}`, kind: "pin", label: p.label, color: "#c0392b", layer: "places", visibility: "dm" in p ? "dm" : "party",
    entityId: idOf(p.entity), at: { x: p.at[0], y: p.at[1] }, icon: p.icon, ...("child" in p ? { childMapId: mapIds[p.child as "town" | "chapel"] } : {}),
  }));
  const features = [
    ...pins,
    { id: "region-fen", kind: "region", label: "Fenmoor lands", color: "#2e8b57", layer: "political", visibility: "party", points: [{ x: 640, y: 720 }, { x: 900, y: 700 }, { x: 960, y: 900 }, { x: 700, y: 960 }] },
    { id: "route-marsh", kind: "route", label: "Low-tide path", color: "#8e5a2b", layer: "travel", visibility: "party", points: [{ x: 700, y: 840 }, { x: 640, y: 760 }, { x: 560, y: 660 }] },
    { id: "secret-tunnel", kind: "route", label: "Wreckers' tunnel", color: "#8e44ad", layer: "secrets", visibility: "dm", points: [{ x: 700, y: 840 }, { x: 760, y: 800 }] },
    { id: "y-party", kind: "party", label: "Party", color: "#4a9eff", layer: "party", visibility: "party", at: { x: 700, y: 840 }, trail: [{ x: 560, y: 660 }, { x: 640, y: 760 }] },
  ];
  const asset = (art: string) => ids.assets[art]?.id ?? null;
  const maps: Row[] = [
    { id: mapIds.world, world_id: worldId, kind: "world", name: MAPS.world.name, asset_id: asset(MAPS.world.art), grid: { type: "none", size: 70, offsetX: 0, offsetY: 0, feet: 5, milesPer100px: 6, scale: "region" }, tags: [], notes: "The coast around Brinehold.", features, location_id: idOf("region"), parent_id: null },
    { id: mapIds.town, world_id: worldId, kind: "world", name: MAPS.town.name, asset_id: asset(MAPS.town.art), grid: { type: "none", size: 70, offsetX: 0, offsetY: 0, feet: 5, milesPer100px: 0.1, scale: "settlement" }, tags: [], notes: "Harbor at the bottom, manor at the top right.", features: [], location_id: idOf("place-brinehold"), parent_id: mapIds.world },
    { id: mapIds.chapel, world_id: worldId, kind: "battle", name: MAPS.chapel.name, asset_id: asset(MAPS.chapel.art), grid: { type: "square", size: 70, offsetX: 0, offsetY: 0, feet: 5, scale: "room" }, tags: ["dungeon"], notes: "Knee-deep water in the south half.", features: [], location_id: idOf("place-chapel"), parent_id: mapIds.world, encounter_id: idOf("encounter") },
  ];
  const c = 70;
  const box = (x1: number, y1: number, x2: number, y2: number) => [{ x: x1 * c, y: y1 * c }, { x: x2 * c, y: y1 * c }, { x: x2 * c, y: y2 * c }, { x: x1 * c, y: y2 * c }];
  const token = (ref: string, name: string, x: number, y: number, side: string, extra: Row = {}) => ({ id: `tok-${name.toLowerCase().replace(/\W+/g, "-")}`, name, x: (x + 0.5) * c, y: (y + 0.5) * c, cells: 1, side, ...(ref && ids.assets[ref] ? { assetId: ids.assets[ref].id } : {}), ...extra });
  const mapStates: Row[] = [{
    id: uuid(), map_id: mapIds.chapel, world_id: worldId, session_id: null,
    state: {
      tokens: [
        token("pc-brannoc", "Brannoc", 9, 13, "pc"), token("pc-wren", "Wren", 10, 13, "pc"), token("pc-tamsin", "Tamsin", 9, 12, "pc"),
        token("creature-ghoul", "Brine ghoul 1", 6, 10, "foe", { hidden: true }), token("creature-ghoul", "Brine ghoul 2", 13, 11, "foe", { hidden: true }),
        token("", "Altar lantern", 10, 2, "object", { color: "#e8c35a" }),
      ],
      fog: { enabled: true, ops: [{ id: "fog-door", kind: "poly", op: "reveal", label: "Entrance", points: box(7, 11, 13, 15) }] },
      areas: [
        { id: "area-nave", label: "Flooded nave", points: box(0.5, 4, 19.5, 14.5), entityId: idOf("room-1") },
        { id: "area-altar", label: "Altar", points: box(3.5, 0.5, 16.5, 4), entityId: idOf("room-2") },
        { id: "area-vestry", label: "Vestry", points: box(17, 0.5, 19.5, 3.5), entityId: idOf("room-3") },
      ],
      drawings: [{ id: "draw-1", kind: "text", at: { x: 2 * c, y: 9.5 * c }, text: "Deep water", color: "#7fd6c8", size: 28, dmOnly: true }],
    },
  }];

  const handouts: Row[] = HANDOUTS.map((h) => ({
    id: uuid(), world_id: worldId, title: h.title, style: h.style, body: h.body, asset_id: "art" in h ? asset(h.art as string) : null,
    clue_id: null, revealed_at: "revealed" in h ? iso(7) : null,
  }));
  const handoutReveals: Row[] = HANDOUTS.flatMap((h) => ("art" in h && asset(h.art as string) ? [{ id: uuid(), campaign_id: campaignId, asset_id: asset(h.art as string), user_id: null, caption: h.title, revealed_at: iso(7) }] : []));

  const relationships: Row[] = RELATIONSHIPS.map((r) => ({
    id: uuid(), world_id: worldId, from_id: idOf(r.from), to_id: idOf(r.to), kind: r.kind, label: r.label, reverse_label: r.reverse ?? "", attitude: r.attitude ?? 0, dm_only: r.dm ?? false, note: r.note ?? "",
  }));

  // What the players have learned: everything marked party is revealed in this campaign.
  // House Fenmoor shows only part of its page: the players don't know what it's up to yet.
  const reveals: Row[] = all.filter((e) => e.party).map((e) => ({ entity_id: idOf(e.ref), campaign_id: campaignId, revealed: true, tier: e.ref === "faction-fenmoor" ? "partial" : "full", revealed_at: iso(e.ref === "faction-fenmoor" ? 7 : 14) }));

  // Things waiting on the DM: a player pitch, transcript suggestions, AI reminders.
  const s3 = sessions.find((s) => s.number === 3)!.id;
  const proposals: Row[] = [
    { id: uuid(), campaign_id: campaignId, source: "player", author_name: "Jess (Wren)", kind: "new", entity_type: "npc", name: "Lettie Talloway", body: "Wren's older sister. Signed on to the Gannet as a cook. Wren thinks she survived and is hiding from someone.", status: "pending", created_at: iso(3) },
    { id: uuid(), campaign_id: campaignId, source: "player", author_name: "Sam (Brannoc)", kind: "addition", target_id: idOf("place-tavern"), entity_type: "location", name: "", body: "The bartender keeps a jar of teeth behind the bar. One for every fight he's broken up.", status: "changes", created_at: iso(5) },
    { id: uuid(), campaign_id: campaignId, source: "transcript", author_name: "Transcript", kind: "addition", target_id: idOf("npc-orrin"), entity_type: "npc", name: "", body: "Orrin's ship is called the Sly Heron and is moored at the far end of the long pier.", cite: "Session 3, 0:42: \"the Sly Heron's at the end of the pier, friend\"", session_id: s3, confidence: 0.86, status: "pending", created_at: iso(6) },
    { id: uuid(), campaign_id: campaignId, source: "transcript", author_name: "Transcript", kind: "new", entity_type: "npc", name: "Garrow the bargeman", body: "Ferries people across the marsh at low tide. Charges in eels.", cite: "Session 3, 0:12", session_id: s3, confidence: 0.72, status: "pending", created_at: iso(6) },
  ];
  const comments: Row[] = [{ id: uuid(), proposal_id: proposals[1].id, campaign_id: campaignId, author_id: userId, author_name: "DM", body: "Love it. Make it the cook, not the bartender?", created_at: iso(4) }];
  const reminders: Row[] = [
    { id: uuid(), campaign_id: campaignId, session_id: s3, text: "Brannoc still owes the watch captain 20 gp.", why: "Consequence from session 2 lands at the manor.", sources: [], status: "open" },
    { id: uuid(), campaign_id: campaignId, session_id: s3, text: "Seraphine missed session 3's ending. Recap the vestry for her.", why: "She arrived late.", sources: [], status: "open" },
  ];

  const batches: Batch[] = [
    { table: "campaigns", rows: [campaign] },
    ...levels(entities).map((rows) => ({ table: "entities", rows })),
    { table: "entity_secrets", rows: secrets },
    { table: "entity_links", rows: dedupeLinks(links) },
    { table: "relationships", rows: relationships },
    { table: "asset_links", rows: assetLinks },
    { table: "sessions", rows: sessions },
    { table: "session_events", rows: events },
    { table: "appearances", rows: appearances },
    { table: "player_settings", rows: [{ campaign_id: campaignId, sync_stats: true }] },
    { table: "pc_sheets", rows: sheets },
    { table: "entity_campaign_state", rows: reveals },
    { table: "maps", rows: maps.filter((m) => !m.parent_id) },
    { table: "maps", rows: maps.filter((m) => m.parent_id) },
    { table: "map_states", rows: mapStates },
    { table: "map_reveals", rows: [{ campaign_id: campaignId, map_id: mapIds.world }] },
    { table: "handouts", rows: handouts },
    { table: "handout_reveals", rows: handoutReveals },
    { table: "party_notes", rows: [{ campaign_id: campaignId, inventory: "Party coin: 112 gp, 30 sp\nRope (50 ft) × 2\nKey from the Lanternrock oil room\nGhoul's silver ring", notes: "Ask Nix about the lens. Don't trust anyone in green.", updated_by: userId }] },
    { table: "proposals", rows: proposals },
    { table: "proposal_comments", rows: comments },
    { table: "ai_reminders", rows: reminders },
    { table: "campaign_invites", rows: [{ campaign_id: campaignId, label: "Sample test link", role: "player", expires_at: iso(-30), max_uses: 10, created_by: userId }] },
    // The party is in Brinehold (needs the place to exist first).
    { table: "campaigns", update: { id: campaignId }, rows: [{ current_place_id: idOf("place-brinehold") }] },
  ];
  return batches.map((b) => ({ ...b, rows: complete(b.rows) }));
}

/**
 * A multi-row insert sends every column for every row, and a missing value is sent as null.
 * Fill gaps the way the columns default: ids and numbers null, text "", lists [].
 */
export function complete(rows: Row[]): Row[] {
  const keys = new Map<string, unknown>();
  for (const r of rows) for (const [k, v] of Object.entries(r)) if (v !== null && v !== undefined && !keys.has(k)) keys.set(k, v);
  for (const r of rows) for (const k of Object.keys(r)) if (!keys.has(k)) keys.set(k, null);
  const blank = (k: string, sample: unknown) => (k.endsWith("_id") || k.endsWith("_at") || typeof sample !== "string" ? (Array.isArray(sample) ? [] : null) : "");
  return rows.map((r) => Object.fromEntries([...keys].map(([k, sample]) => [k, k in r && r[k] !== undefined ? r[k] : blank(k, sample)])));
}

/** Session 3's renown, already moved on its own (as After does), so Home and After show it with Undo and Change. */
function renown3(id: string, trackId: string, at: string) {
  return { at, session: 3, state: "done", aiDone: true, changes: [{ id, trackId, name: "Standing with the Tide Guild", by: 1, why: "Bought a round for the dock crew after the chapel", state: "auto" }] };
}

/** Session 4's prep checklist, with ids and the 8 default sections filled in. */
function prep4(text: (s: string) => string): Prep {
  const raw = { sections: Object.entries(PREP_4).map(([key, items]) => ({ key, items: items.map((it, i) => ({ id: `${key}-${i}`, text: text(it.text), done: Boolean(it.done) })) })) };
  return readPrep(raw);
}

/** Links an entity's notes and fields make, the same way saving it in the editor does. */
export function entityLinks(id: string, md: string, dmMd: string, values: Record<string, string>, defs: FieldDef[]) {
  const out = [
    ...extractMentions(md).map((m) => ({ target_id: m.id, context: m.context, dm_only: false })),
    ...extractMentions(dmMd).map((m) => ({ target_id: m.id, context: m.context, dm_only: true })),
  ];
  for (const d of defs) {
    const v = values[d.key];
    if (!v) continue;
    if (d.kind === "link" && /^[0-9a-f-]{36}$/.test(v)) out.push({ target_id: v, context: d.label, dm_only: Boolean(d.dm) });
    if (d.kind !== "link") for (const m of extractMentions(v)) out.push({ target_id: m.id, context: m.context, dm_only: Boolean(d.dm) });
  }
  return out.filter((l) => l.target_id !== id).map((l) => ({ source_id: id, ...l, context: l.context.slice(0, 300) }));
}

function dedupeLinks(rows: Row[]) {
  const seen = new Set<string>();
  return rows.filter((r) => {
    const k = `${r.source_id}:${r.target_id}:${r.dm_only}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

/** Entities in parent-first batches, so each insert's parent already exists. */
function levels(rows: Row[]): Row[][] {
  const out: Row[][] = [];
  const done = new Set<unknown>();
  let left = rows;
  while (left.length) {
    const ready = left.filter((r) => !r.parent_id || done.has(r.parent_id));
    if (!ready.length) throw new Error("Sample entities have a parent loop");
    out.push(ready);
    for (const r of ready) done.add(r.id);
    left = left.filter((r) => !ready.includes(r));
  }
  return out;
}

/** A plain filled-in entity for a type the sample content doesn't cover yet. */
export function filler(t: (typeof TYPES)[number]): SampleEntity {
  const fields: Record<string, string> = {};
  for (const f of t.fields) {
    if (f.kind === "link" || f.kind === "image") continue;
    fields[f.key] = f.options?.[0] ?? (f.kind === "number" ? "1" : f.kind === "check" ? "yes" : f.kind === "dice" ? "1d6" : f.kind === "clock" ? "1/4" : `Sample ${f.label.toLowerCase()}`);
  }
  return { ref: `filler-${t.key}`, type: t.key, name: `Sample ${t.label.toLowerCase()}`, summary: t.summaryHint || `A sample ${t.label.toLowerCase()}`, fields };
}
