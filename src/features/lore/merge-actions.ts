"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/features/worlds/data";
import type { Json } from "@/lib/supabase/types";
import { readBody } from "./data";
import { mergeSides, replaceId, replaceInFields, type MergeChoices, type MergeSide } from "./duplicates";
import { saveLinks } from "./links";
import { typeDef } from "./registry";

const uuid = z.uuid();
const pick = z.enum(["a", "b"]);
const choices = z.object({
  name: pick,
  summary: pick,
  status: pick,
  md: z.enum(["a", "b", "both"]),
  dmMd: z.enum(["a", "b", "both"]),
  fields: z.record(z.string().max(60), pick),
});

async function side(id: string) {
  const { supabase } = await requireUser();
  const { data: e, error } = await supabase.from("entities").select("*").eq("id", id).single();
  if (error || !e) throw new Error("Entry not found");
  const { data: sec } = await supabase.from("entity_secrets").select("body").eq("entity_id", id).maybeSingle();
  const open = readBody(e.body);
  const dm = readBody(sec?.body);
  const s: MergeSide = {
    id: e.id,
    name: e.name,
    summary: e.summary ?? "",
    status: e.status ?? "",
    aliases: e.aliases ?? [],
    tags: e.tags ?? [],
    md: open.md ?? "",
    dmMd: dm.md ?? "",
    fields: (e.fields ?? {}) as Record<string, string>,
    dmFields: dm.fields ?? {},
  };
  return { row: e, side: s };
}

/**
 * Merge b into a (T-01.09.02). a keeps the chosen parts of b; every link, appearance, log line,
 * asset, map, handout and @-mention that pointed at b now points at a. b is archived, not deleted,
 * so its history and its own revisions stay.
 */
export async function mergeEntities(input: { worldId: string; keepId: string; dropId: string; choices: MergeChoices }) {
  const worldId = uuid.parse(input.worldId);
  const A = uuid.parse(input.keepId);
  const B = uuid.parse(input.dropId);
  if (A === B) throw new Error("Pick two different entries");
  const c = choices.parse(input.choices);
  const { supabase } = await requireUser();
  const [a, b] = await Promise.all([side(A), side(B)]);
  if (a.row.world_id !== worldId || b.row.world_id !== worldId) throw new Error("Both entries must be in this world");

  const today = new Date().toISOString().slice(0, 10);
  const m = mergeSides(a.side, b.side, c, today);
  const check = (r: { error: { message: string } | null }) => {
    if (r.error) throw new Error(r.error.message);
  };

  check(
    await supabase
      .from("entities")
      .update({ name: m.name, summary: m.summary, status: m.status, aliases: m.aliases, tags: m.tags, fields: m.fields, body: { ...(a.row.body as object), md: m.md } as NonNullable<Json> })
      .eq("id", A),
  );
  check(await supabase.from("entity_secrets").upsert({ entity_id: A, world_id: worldId, body: { md: m.dmMd, fields: m.dmFields } }));

  // Entries that mention or link to b: rewrite their text and link fields, then rebuild their links.
  const { data: back } = await supabase.from("entity_links").select("source_id").eq("target_id", B).limit(2000);
  const sources = [...new Set((back ?? []).map((l) => l.source_id))].filter((id) => id !== A && id !== B);
  for (const id of sources) {
    const s = await side(id).catch(() => null);
    if (!s) continue;
    const md = replaceId(s.side.md, B, A);
    const dmMd = replaceId(s.side.dmMd, B, A);
    const fields = replaceInFields(s.side.fields, B, A);
    const dmFields = replaceInFields(s.side.dmFields, B, A);
    await supabase.from("entities").update({ fields, body: { ...(s.row.body as object), md } as NonNullable<Json> }).eq("id", id);
    await supabase.from("entity_secrets").upsert({ entity_id: id, world_id: worldId, body: { md: dmMd, fields: dmFields } });
    await saveLinks(id, s.row.type, md, dmMd, { ...fields, ...dmFields }, typeDef(s.row.type).fields);
  }
  await saveLinks(A, a.row.type, m.md, m.dmMd, { ...m.fields, ...m.dmFields }, typeDef(a.row.type).fields);
  await supabase.from("entity_links").delete().eq("source_id", B);

  // Rows that point at b by id. Rows with a composite key move one by one so duplicates are skipped.
  const { data: apps } = await supabase.from("appearances").select("*").eq("entity_id", B);
  for (const r of apps ?? []) {
    await supabase.from("appearances").upsert({ ...r, entity_id: A }, { onConflict: "entity_id,session_id,role", ignoreDuplicates: true });
  }
  await supabase.from("appearances").delete().eq("entity_id", B);
  const { data: assets } = await supabase.from("asset_links").select("*").eq("entity_id", B);
  for (const r of assets ?? []) {
    await supabase.from("asset_links").upsert({ ...r, entity_id: A }, { onConflict: "asset_id,entity_id,role", ignoreDuplicates: true });
  }
  await supabase.from("asset_links").delete().eq("entity_id", B);
  const { data: states } = await supabase.from("entity_campaign_state").select("*").eq("entity_id", B);
  for (const r of states ?? []) {
    await supabase.from("entity_campaign_state").upsert({ ...r, entity_id: A } as never, { onConflict: "entity_id,campaign_id", ignoreDuplicates: true });
  }
  await supabase.from("entity_campaign_state").delete().eq("entity_id", B);
  await supabase.from("review_cards").delete().eq("entity_id", B);
  await supabase.from("session_events").update({ entity_id: A }).eq("entity_id", B);
  const { data: logs } = await supabase.from("session_events").select("id, text").ilike("text", `%](${B})%`).limit(2000);
  for (const l of logs ?? []) await supabase.from("session_events").update({ text: replaceId(l.text, B, A) }).eq("id", l.id);
  await supabase.from("sessions").update({ location_id: A }).eq("location_id", B);
  await supabase.from("maps").update({ location_id: A }).eq("location_id", B);
  // Pins and regions on world maps point at entries through features[].entityId.
  const { data: pinned } = await supabase.from("maps").select("id, features").contains("features", [{ entityId: B }]);
  for (const m of pinned ?? []) {
    const features = (Array.isArray(m.features) ? m.features : []).map((f) => (f && typeof f === "object" && !Array.isArray(f) && f.entityId === B ? { ...f, entityId: A } : f));
    await supabase.from("maps").update({ features }).eq("id", m.id);
  }
  await supabase.from("handouts").update({ clue_id: A }).eq("clue_id", B);
  // Typed relationships move to the kept entry; a tie between the two would point at itself, so it goes.
  await supabase.from("relationships").delete().or(`and(from_id.eq.${A},to_id.eq.${B}),and(from_id.eq.${B},to_id.eq.${A})`);
  await supabase.from("relationships").update({ from_id: A }).eq("from_id", B);
  await supabase.from("relationships").update({ to_id: A }).eq("to_id", B);
  await supabase.from("entities").update({ parent_id: A }).eq("parent_id", B);

  check(
    await supabase
      .from("entities")
      .update({ archived_at: new Date().toISOString(), fields: { ...b.side.fields, merged_into: A } })
      .eq("id", B),
  );
  revalidatePath(`/w/${worldId}`, "layout");
  return { id: A };
}
