"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { readBody } from "@/features/lore/data";
import { splitFields, typeDef } from "@/features/lore/registry";
import { AUTHORED_TAG } from "@/features/proposals/proposals";
import { requireUser } from "@/features/worlds/data";
import { saveLinks } from "@/features/lore/links";
import { BUILD_KEYS, mergeGuideFields, type BuildKind } from "./build";
import { answerTitle, formatBonds, GUIDE_TYPE, listLines, ZERO_TAG, type Bond } from "./zero";

const uuid = z.uuid();
const text = (n: number) => z.string().max(n);
const page = (worldId: string, campaignId: string) => revalidatePath(`/w/${worldId}/c/${campaignId}/zero`);

/** Save the campaign guide (T-02.02.01, T-02.02.02). Made on first save and shared with the party. */
export async function saveGuide(input: { worldId: string; campaignId: string; pitch: string; fields: Record<string, string> }) {
  const worldId = uuid.parse(input.worldId);
  const campaignId = uuid.parse(input.campaignId);
  const pitch = text(500).parse(input.pitch).trim();
  const submitted = z.record(z.string(), text(4000)).parse(input.fields);
  const { open } = splitFields(GUIDE_TYPE, submitted);
  const isGuideKey = (k: string) => !BUILD_KEYS.includes(k);
  const { supabase } = await requireUser();
  const { data: cur } = await supabase.from("entities").select("id, fields").eq("campaign_id", campaignId).eq("type", GUIDE_TYPE).is("archived_at", null).order("created_at").limit(1).maybeSingle();
  if (cur) {
    // The guide form writes only its own fields, so it never undoes a build step.
    const fields = mergeGuideFields((cur.fields ?? {}) as Record<string, string>, submitted, open, isGuideKey);
    const { error } = await supabase.from("entities").update({ summary: pitch, fields, status: "shared" }).eq("id", cur.id);
    if (error) throw new Error(error.message);
  } else {
    const { error } = await supabase.from("entities").insert({
      world_id: worldId,
      campaign_id: campaignId,
      type: GUIDE_TYPE,
      name: "Campaign guide",
      summary: pitch,
      fields: mergeGuideFields({}, submitted, open, isGuideKey),
      status: "shared",
      visibility: "party",
    });
    if (error) throw new Error(error.message);
  }
  if (pitch) await supabase.from("campaigns").update({ summary: pitch }).eq("id", campaignId);
  page(worldId, campaignId);
  revalidatePath(`/play/${campaignId}/guide`);
}

/** Save some of a PC's fields (backstory intake, bonds). DM-only ones go to entity_secrets. */
export async function savePcFields(input: { worldId: string; campaignId: string; id: string; values: Record<string, string> }) {
  const id = uuid.parse(input.id);
  const values = z.record(z.string().regex(/^[a-z_]{1,40}$/), text(4000)).parse(input.values);
  const def = typeDef("pc");
  const dmKeys = new Set(def.fields.filter((f) => f.dm).map((f) => f.key));
  const known = new Set(def.fields.map((f) => f.key));
  const { supabase } = await requireUser();
  const { data: e } = await supabase.from("entities").select("id, type, world_id, fields, entity_secrets(body)").eq("id", id).single();
  if (!e || e.type !== "pc") throw new Error("Character not found");
  const open = { ...((e.fields ?? {}) as Record<string, string>) };
  const secret = Array.isArray(e.entity_secrets) ? e.entity_secrets[0] : e.entity_secrets;
  const body = readBody(secret?.body);
  const dm = { ...(body.fields ?? {}) };
  let dmChanged = false;
  for (const [k, v] of Object.entries(values)) {
    if (!known.has(k)) continue;
    if (dmKeys.has(k)) {
      dm[k] = v.trim();
      dmChanged = true;
    } else open[k] = v.trim();
  }
  const { error } = await supabase.from("entities").update({ fields: open }).eq("id", id);
  if (error) throw new Error(error.message);
  if (dmChanged) {
    const { error: e2 } = await supabase.from("entity_secrets").upsert({ entity_id: id, world_id: e.world_id, body: { md: body.md ?? "", fields: dm } });
    if (e2) throw new Error(e2.message);
  }
  page(uuid.parse(input.worldId), uuid.parse(input.campaignId));
}

/** Save a PC's bonds; each bond also shows on the other PC's side. */
export async function saveBonds(input: { worldId: string; campaignId: string; id: string; bonds: Bond[] }) {
  const bonds = z.array(z.object({ id: uuid, name: text(200), how: text(300) })).max(12).parse(input.bonds);
  await savePcFields({ ...input, values: { bonds: formatBonds(bonds) } });
}

/**
 * A player's answer to a world question (T-02.02.03, T-02.02.04) becomes lore they wrote:
 * tagged player-authored and session-zero, credited, and shared with the party unless kept back.
 */
export async function saveAnswer(input: { worldId: string; campaignId: string; pcId: string; question: string; answer: string; name?: string; share: boolean }) {
  const worldId = uuid.parse(input.worldId);
  const campaignId = uuid.parse(input.campaignId);
  const question = text(300).parse(input.question).trim();
  const answer = text(4000).parse(input.answer).trim();
  if (!answer) throw new Error("Write the answer first");
  const { supabase } = await requireUser();
  const { data: pc } = await supabase.from("entities").select("id, name, fields").eq("id", uuid.parse(input.pcId)).single();
  if (!pc) throw new Error("Character not found");
  const player = ((pc.fields ?? {}) as Record<string, string>).player;
  const who = player ? `${pc.name} (${player})` : pc.name;
  const name = (input.name ?? "").trim().slice(0, 200) || answerTitle(question, answer, pc.name);
  const { data, error } = await supabase
    .from("entities")
    .insert({
      world_id: worldId,
      type: "lore",
      name,
      summary: question,
      tags: [AUTHORED_TAG, ZERO_TAG],
      body: { md: `**${question}**\n\n${answer}\n\n_Answered by ${who} at session zero._` },
      visibility: input.share ? "party" : "dm",
    })
    .select("id, name, summary, body")
    .single();
  if (error) throw new Error(error.message);
  page(worldId, campaignId);
  return { id: data.id, name: data.name, summary: data.summary, md: readBody(data.body).md ?? "" };
}

/** Session −1/0 steps: save some guide fields without touching the pitch or the others. */
export async function saveBuildFields(input: { worldId: string; campaignId: string; values: Record<string, string> }) {
  const worldId = uuid.parse(input.worldId);
  const campaignId = uuid.parse(input.campaignId);
  const submitted = z.record(z.string(), text(4000)).parse(input.values);
  const { open } = splitFields(GUIDE_TYPE, submitted);
  const isBuildKey = (k: string) => BUILD_KEYS.includes(k);
  const { supabase } = await requireUser();
  const { data: cur } = await supabase.from("entities").select("id, fields").eq("campaign_id", campaignId).eq("type", GUIDE_TYPE).is("archived_at", null).order("created_at").limit(1).maybeSingle();
  if (cur) {
    const { error } = await supabase.from("entities").update({ fields: mergeGuideFields((cur.fields ?? {}) as Record<string, string>, submitted, open, isBuildKey) }).eq("id", cur.id);
    if (error) throw new Error(error.message);
  } else {
    const { error } = await supabase.from("entities").insert({ world_id: worldId, campaign_id: campaignId, type: GUIDE_TYPE, name: "Campaign guide", summary: "", fields: mergeGuideFields({}, submitted, open, isBuildKey), status: "shared", visibility: "party" });
    if (error) throw new Error(error.message);
  }
  page(worldId, campaignId);
  revalidatePath(`/play/${campaignId}/guide`);
}

/**
 * Session −1/0, step 4: a faction, NPC or place made at the table. It is a real entry, tagged
 * session-zero, credited to whoever made it and shared with the party. A faction can name one it
 * opposes; an NPC can name its faction.
 */
export async function addBuildEntry(input: { worldId: string; campaignId: string; type: BuildKind; name: string; facts: string; by?: string; linkId?: string }) {
  const worldId = uuid.parse(input.worldId);
  const campaignId = uuid.parse(input.campaignId);
  const type = z.enum(["faction", "npc", "location"]).parse(input.type);
  const name = text(200).parse(input.name).trim();
  const facts = text(2000).parse(input.facts).trim();
  const by = text(120).parse(input.by ?? "").trim();
  if (!name) throw new Error("Give it a name first");
  const { supabase } = await requireUser();
  let link: { id: string; name: string } | null = null;
  if (input.linkId) {
    const { data: l } = await supabase.from("entities").select("id, name, type, world_id").eq("id", uuid.parse(input.linkId)).maybeSingle();
    if (!l || l.world_id !== worldId || l.type !== "faction") throw new Error("Pick a faction from this world");
    link = { id: l.id, name: l.name };
  }
  const lines = listLines(facts);
  const md = [lines.map((l) => `- ${l}`).join("\n"), by ? `_Made by ${by} at session zero._` : "_Made at session zero._"].filter(Boolean).join("\n\n");
  const fields: Record<string, string> = type === "npc" && link ? { member_of: link.id } : {};
  const { data, error } = await supabase
    .from("entities")
    .insert({ world_id: worldId, type, name, summary: (lines[0] ?? "").slice(0, 240), tags: [ZERO_TAG], body: { md }, fields, visibility: "party", status: typeDef(type).statuses[0] })
    .select("id, name, type, summary, fields")
    .single();
  if (error) throw new Error(error.message);
  const dmFields: Record<string, string> = type === "faction" && link ? { rivals: `@[${link.name.replace(/[[\]]/g, "")}](${link.id})` } : {};
  if (Object.keys(dmFields).length) {
    const { error: e2 } = await supabase.from("entity_secrets").upsert({ entity_id: data.id, world_id: worldId, body: { md: "", fields: dmFields } });
    if (e2) throw new Error(e2.message);
  }
  await saveLinks(data.id, type, md, "", { ...fields, ...dmFields }, typeDef(type).fields);
  page(worldId, campaignId);
  return { id: data.id, name: data.name, type: data.type, summary: data.summary, fields: { ...((data.fields ?? {}) as Record<string, string>), ...dmFields } };
}
