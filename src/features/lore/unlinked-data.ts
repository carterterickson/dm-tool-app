import "server-only";
import { requireUser } from "@/features/worlds/data";
import { readBody } from "./data";
import { findUnlinked, matchNames } from "./unlinked";

export type UnlinkedSource = { id: string; name: string; type: string; dm: boolean; md: string; hits: string[] };

const like = (n: string) => `%${n.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;

/**
 * Notes in this world that name the entity without linking it (T-01.04.04).
 * Searches page notes and DM notes; field values are left out. At most 4 names, 30 pages each.
 */
export async function unlinkedMentions(worldId: string, target: { id: string; name: string; aliases: string[] }): Promise<UnlinkedSource[]> {
  const names = matchNames(target.name, target.aliases).slice(0, 4);
  if (!names.length) return [];
  const { supabase } = await requireUser();
  const [open, secret] = await Promise.all([
    Promise.all(
      names.map((n) =>
        supabase.from("entities").select("id, name, type, body").eq("world_id", worldId).is("archived_at", null).neq("id", target.id).ilike("body->>md", like(n)).limit(30),
      ),
    ),
    Promise.all(
      names.map((n) =>
        supabase
          .from("entity_secrets")
          .select("body, entity:entities!inner(id, name, type, archived_at)")
          .eq("world_id", worldId)
          .neq("entity_id", target.id)
          .ilike("body->>md", like(n))
          .limit(30),
      ),
    ),
  ]);
  const out = new Map<string, UnlinkedSource>();
  const add = (id: string, name: string, type: string, dm: boolean, md: string) => {
    const key = `${id}:${dm}`;
    if (out.has(key)) return;
    const hits = findUnlinked(md, names);
    if (hits.length) out.set(key, { id, name, type, dm, md, hits: [...new Set(hits.map((h) => h.context))].slice(0, 3) });
  };
  for (const r of open) for (const e of r.data ?? []) add(e.id, e.name, e.type, false, readBody(e.body).md ?? "");
  for (const r of secret)
    for (const s of r.data ?? []) if (s.entity && !s.entity.archived_at) add(s.entity.id, s.entity.name, s.entity.type, true, readBody(s.body).md ?? "");
  return [...out.values()].sort((a, b) => a.name.localeCompare(b.name));
}
