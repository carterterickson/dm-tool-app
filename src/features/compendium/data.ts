import "server-only";
import { createClient } from "@/lib/supabase/server";
import {
  bookRef,
  usesEntry,
  pickRow,
  type CompendiumKind,
  type CompendiumRow,
  type ShownEntry,
} from "./entry";

export type { ShownEntry };

const COLS =
  "id, kind, name, summary, data, data_format, content_sources(title)";

type Raw = {
  id: string;
  kind: string;
  name: string;
  summary: string;
  data: unknown;
  data_format: string;
  content_sources: { title: string } | null;
};

const toRow = (r: Raw): CompendiumRow => ({
  id: r.id,
  kind: r.kind as CompendiumKind,
  name: r.name,
  summary: r.summary,
  data: (r.data ?? {}) as Record<string, unknown>,
  data_format: r.data_format,
  source: r.content_sources?.title ?? "",
});

async function rowsById(ids: string[]): Promise<CompendiumRow[]> {
  if (!ids.length) return [];
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("compendium_entries")
    .select(COLS)
    .in("id", ids);
  if (error) throw new Error(error.message);
  return ((data ?? []) as unknown as Raw[]).map(toRow);
}

/** Book index rows borrow the SRD's text; everything else shows its own. */
async function show(rows: CompendiumRow[]): Promise<ShownEntry[]> {
  const srdIds = rows
    .map((r) => bookRef(r)?.srdId)
    .filter((x): x is string => !!x);
  const srd = new Map((await rowsById(srdIds)).map((r) => [r.id, r]));
  return rows.map((r) => {
    const ref = bookRef(r);
    const borrowed = ref?.srdId ? srd.get(ref.srdId) : undefined;
    const where = ref?.page ? `${r.source}, p. ${ref.page}` : r.source;
    return {
      id: r.id,
      kind: r.kind,
      name: r.name,
      summary: r.summary,
      source: borrowed ? `${where} · text from ${borrowed.source}` : where,
      data: ref ? (borrowed?.data ?? null) : r.data,
    };
  });
}

/** Entries by id, for `@[Name](lib:id)` mentions and the Library's entry page. */
export async function entriesById(
  ids: string[],
): Promise<Map<string, ShownEntry>> {
  const wanted = [...new Set(ids)].slice(0, 60);
  return new Map((await show(await rowsById(wanted))).map((e) => [e.id, e]));
}

/**
 * Entries for `[[spell:Fireball]]`-style embeds, keyed `kind:lowercase name`. Looks up at
 * most 8 names; a name with no exact (case-insensitive) match is left out.
 */
export async function entriesByName(
  refs: { kind: CompendiumKind; name: string }[],
): Promise<Record<string, ShownEntry>> {
  const seen = new Set<string>();
  const wanted = refs
    .map((r) => ({ kind: r.kind, name: r.name.trim() }))
    .filter((r) => {
      const k = `${r.kind}:${r.name.toLowerCase()}`;
      if (!r.name || seen.has(k)) return false;
      seen.add(k);
      return true;
    })
    .slice(0, 8);
  if (!wanted.length) return {};
  const supabase = await createClient();
  const hits = await Promise.all(
    wanted.map(async (r) => {
      const { data } = await supabase.rpc("search_compendium", {
        q: r.name,
        kinds: [r.kind],
        max_results: 10,
      });
      return (data ?? []).filter(
        (h) => h.name.toLowerCase() === r.name.toLowerCase(),
      );
    }),
  );
  const rows = await rowsById(hits.flat().map((h) => h.id));
  const chosen: CompendiumRow[] = [];
  for (const r of wanted) {
    const best = pickRow(
      rows.filter(
        (x) =>
          x.kind === r.kind && x.name.toLowerCase() === r.name.toLowerCase(),
      ),
    );
    if (best) chosen.push(best);
  }
  const out: Record<string, ShownEntry> = {};
  for (const e of await show(chosen))
    out[`${e.kind}:${e.name.toLowerCase()}`] = e;
  return out;
}

/** The same entry in other books: same kind and name, any source the DM can see. */
export async function otherPrintings(
  e: Pick<ShownEntry, "id" | "kind" | "name">,
) {
  const supabase = await createClient();
  const { data } = await supabase
    .from("compendium_entries")
    .select("id, data, content_sources(title)")
    .eq("kind", e.kind)
    .ilike(
      "name",
      e.name.replace(/[%_\\]/g, (c) => `\\${c}`),
    )
    .neq("id", e.id)
    .limit(12);
  return (
    (data ?? []) as unknown as {
      id: string;
      data: Record<string, unknown>;
      content_sources: { title: string } | null;
    }[]
  )
    .map((r) => {
      const page =
        typeof r.data?.book_page === "number" ? r.data.book_page : null;
      return {
        id: r.id,
        label: `${r.content_sources?.title ?? ""}${page ? `, p. ${page}` : ""}`,
      };
    })
    .sort((a, b) => a.label.localeCompare(b.label));
}

/**
 * Lore pages that mention or embed this entry, in the DM's worlds (RLS). The database finds
 * candidates by id or name in the notes and the reference fields (a creature's stat block,
 * an encounter's monsters); `usesEntry` then checks them as the wiki parses them.
 */
export async function lorePagesUsing(
  e: Pick<ShownEntry, "id" | "kind" | "name">,
) {
  const supabase = await createClient();
  const esc = (s: string) => s.replace(/[%_\\]/g, (c) => `\\${c}`);
  const q = (col: string, p: string) => `${col}.ilike.${JSON.stringify(p)}`;
  const byId = `%lib:${e.id}%`;
  const byName = `%${esc(e.name.trim())}%`;
  const openOr = [
    q("body->>md", byId),
    q("body->>md", byName),
    q("fields->>statblock", byName),
  ].join(",");
  const secretOr = [
    q("body->>md", byId),
    q("body->>md", byName),
    q("body->fields->>foes", byId),
  ].join(",");
  type Page = {
    id: string;
    name: string;
    type: string;
    world_id: string;
    archived_at: string | null;
  };
  const [open, secret] = await Promise.all([
    supabase
      .from("entities")
      .select("id, name, type, world_id, archived_at, body, fields")
      .is("archived_at", null)
      .or(openOr)
      .limit(60),
    supabase
      .from("entity_secrets")
      .select("body, entity:entities(id, name, type, world_id, archived_at)")
      .or(secretOr)
      .limit(60),
  ]);
  const texts = (body: unknown, fields: unknown) => {
    const b = (body ?? {}) as { md?: unknown; fields?: unknown };
    const f = {
      ...((b.fields ?? {}) as Record<string, unknown>),
      ...((fields ?? {}) as Record<string, unknown>),
    };
    return [b.md, ...Object.values(f)].filter(
      (t): t is string => typeof t === "string",
    );
  };
  const out = new Map<
    string,
    { id: string; name: string; type: string; world_id: string }
  >();
  const keep = (p: Page | null, t: string[], statblock?: unknown) => {
    if (!p || p.archived_at) return;
    const asStat =
      e.kind === "creature" &&
      p.type === "creature" &&
      typeof statblock === "string" &&
      statblock.trim().toLowerCase() === e.name.trim().toLowerCase();
    if (asStat || usesEntry(e, t))
      out.set(p.id, {
        id: p.id,
        name: p.name,
        type: p.type,
        world_id: p.world_id,
      });
  };
  for (const r of (open.data ?? []) as unknown as (Page & {
    body: unknown;
    fields: Record<string, unknown> | null;
  })[])
    keep(r, texts(r.body, r.fields), r.fields?.statblock);
  for (const r of (secret.data ?? []) as unknown as {
    body: unknown;
    entity: Page | null;
  }[])
    keep(r.entity, texts(r.body, null));
  return [...out.values()]
    .sort((a, b) => a.name.localeCompare(b.name))
    .slice(0, 20);
}
