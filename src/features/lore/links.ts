import "server-only";
import { z } from "zod";
import { requireUser } from "@/features/worlds/data";
import { extractMentions } from "@/lib/markdown";

const uuid = z.uuid();

/** Rebuilds an entity's outgoing links from its notes, DM notes and field values. */
export async function saveLinks(
  id: string,
  type: string,
  md: string,
  dmMd: string,
  fieldValues: Record<string, string>,
  defs: { key: string; label: string; kind: string; dm?: boolean }[],
) {
  const links = [
    ...extractMentions(md).map((m) => ({ target: m.id, context: m.context, dm_only: false })),
    ...extractMentions(dmMd).map((m) => ({ target: m.id, context: m.context, dm_only: true })),
  ];
  for (const d of defs) {
    const val = fieldValues[d.key];
    if (d.kind === "link" && val && uuid.safeParse(val).success) {
      links.push({ target: val, context: d.label, dm_only: Boolean(d.dm) });
    }
    if (d.kind !== "link" && val) {
      for (const m of extractMentions(val)) links.push({ target: m.id, context: m.context, dm_only: Boolean(d.dm) });
    }
  }
  const { supabase } = await requireUser();
  const { error } = await supabase.rpc("set_entity_links", { p_source: id, p_links: links });
  if (error) throw new Error(error.message);
  void type;
}
