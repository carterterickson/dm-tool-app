"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { LORE_TYPES } from "@/features/lore/registry";
import { requireUser } from "@/features/worlds/data";
import { extractMentions } from "@/lib/markdown";

const uuid = z.uuid();
const loreTypes = LORE_TYPES.map((t) => t.key) as [string, ...string[]];

const item = z.object({
  id: uuid,
  type: z.enum(loreTypes),
  name: z.string().trim().min(1).max(200),
  summary: z.string().max(500),
  status: z.string().max(40),
  tags: z.array(z.string().max(60)).max(30),
  aliases: z.array(z.string().max(60)).max(20),
  md: z.string().max(100_000),
  dmMd: z.string().max(100_000),
  /** Inbox rows from a OneNote import: the likely types, shown as one-tap choices. */
  guesses: z.array(z.enum(loreTypes)).max(4).optional(),
});
export type ImportItem = z.infer<typeof item>;

/**
 * Create one batch of imported notes (T-13.01.01, T-13.01.04). Ids are chosen in the
 * browser so wikilinks across batches resolve. Links are written after each batch;
 * links to notes in a later batch are filled in by `relinkImported`.
 */
export async function importNotes(worldIdRaw: string, raw: ImportItem[]) {
  const worldId = uuid.parse(worldIdRaw);
  const items = z.array(item).max(100).parse(raw);
  const { supabase } = await requireUser();
  const { error } = await supabase.from("entities").insert(
    items.map((i) => ({
      id: i.id,
      world_id: worldId,
      type: i.type,
      name: i.name,
      summary: i.summary,
      status: i.status,
      tags: [...new Set([...i.tags.map((t) => t.toLowerCase()), "imported"])],
      aliases: i.aliases,
      body: { md: i.md },
      fields: i.type === "inbox" && i.guesses?.length ? { guesses: i.guesses.join(",") } : {},
      visibility: "dm" as const,
    })),
  );
  if (error) throw new Error(error.message);
  const secrets = items.filter((i) => i.dmMd.trim()).map((i) => ({ entity_id: i.id, world_id: worldId, body: { md: i.dmMd, fields: {} } }));
  if (secrets.length) {
    const s = await supabase.from("entity_secrets").insert(secrets);
    if (s.error) throw new Error(s.error.message);
  }
  return { created: items.length };
}

/** Second pass: write @-links for every imported note once all of them exist. */
export async function relinkImported(worldIdRaw: string, raw: { id: string; md: string; dmMd: string }[]) {
  const worldId = uuid.parse(worldIdRaw);
  const rows = z.array(z.object({ id: uuid, md: z.string().max(100_000), dmMd: z.string().max(100_000) })).max(200).parse(raw);
  const { supabase } = await requireUser();
  let links = 0;
  for (const r of rows) {
    const l = [
      ...extractMentions(r.md).map((m) => ({ target: m.id, context: m.context, dm_only: false })),
      ...extractMentions(r.dmMd).map((m) => ({ target: m.id, context: m.context, dm_only: true })),
    ];
    if (!l.length) continue;
    const { error } = await supabase.rpc("set_entity_links", { p_source: r.id, p_links: l });
    if (error) throw new Error(error.message);
    links += l.length;
  }
  revalidatePath(`/w/${worldId}`, "layout");
  return { links };
}
