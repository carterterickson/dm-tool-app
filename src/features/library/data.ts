import "server-only";
import { createClient, getUser } from "@/lib/supabase/server";
import type { CompendiumKind } from "@/lib/supabase/types";
import { PAGE_SIZE, rarityFilter, type Filters } from "./browse";

/** The DM's own books (private sources), newest first, with entry counts. */
export async function listMyBooks() {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("content_sources")
    .select("id, title, kind, compendium_entries(count)")
    .in("kind", ["private", "homebrew"])
    .order("imported_at", { ascending: false });
  if (error) throw new Error(error.message);
  return (data ?? []).map((s) => ({
    id: s.id,
    title: s.title,
    kind: s.kind,
    count: s.compendium_entries[0]?.count ?? 0,
  }));
}

export async function searchCompendium(q: string, kinds?: CompendiumKind[]) {
  if (!q.trim()) return [];
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("search_compendium", {
    q,
    kinds,
    max_results: 30,
  });
  if (error) throw new Error(error.message);
  return data ?? [];
}

/** Every creature name the DM can see (SRD plus their own books), to catch OCR'd name typos. */
export async function listCreatureNames(): Promise<string[]> {
  return listNames("creature");
}

/** Every name of one kind the DM can see, to snap a misread name to the known one. */
export async function listNames(
  kind: "creature" | "spell" | "magic_item",
): Promise<string[]> {
  const supabase = await createClient();
  const names = new Set<string>();
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase
      .from("compendium_entries")
      .select("name")
      .eq("kind", kind)
      .range(from, from + 999);
    if (error) throw new Error(error.message);
    for (const r of data ?? []) names.add(r.name);
    if (!data || data.length < 1000) break;
  }
  return [...names].sort();
}

/** The DM's open review queue, oldest first, with the book each entry goes into. */
export async function listQueue() {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("import_queue")
    .select(
      "id, kind, name, pdf_page, book_page, item, issues, reads, image, created_at, content_sources(title)",
    )
    .eq("status", "open")
    .order("created_at", { ascending: true })
    .limit(200);
  if (error) throw new Error(error.message);
  return data ?? [];
}

export type BrowseRow = {
  id: string;
  kind: CompendiumKind;
  name: string;
  summary: string;
  cr: number | null;
  level: number | null;
  rarity: string | null;
  source: string;
  sourceKind: string;
};

/**
 * One page of the Library, filtered and sorted by name (T-12.11). RLS limits rows to the
 * SRD and the DM's own books.
 */
export async function browseLibrary(
  f: Filters,
): Promise<{ rows: BrowseRow[]; total: number }> {
  const supabase = await createClient();
  let q = supabase
    .from("compendium_entries")
    .select(
      "id, kind, name, summary, cr, level, rarity, content_sources!inner(title, kind)",
      {
        count: "exact",
      },
    );
  if (f.kind) q = q.eq("kind", f.kind);
  if (f.book) q = q.eq("source_id", f.book);
  if (f.q) q = q.ilike("name", `%${f.q.replace(/[%_\\]/g, (c) => `\\${c}`)}%`);
  if (f.crMin !== null) q = q.gte("cr", f.crMin);
  if (f.crMax !== null) q = q.lte("cr", f.crMax);
  if (f.level !== null) q = q.eq("level", f.level);
  if (f.rarity) q = q.or(rarityFilter(f.rarity));
  const from = (f.page - 1) * PAGE_SIZE;
  const { data, count, error } = await q
    .order("name")
    .order("id")
    .range(from, from + PAGE_SIZE - 1);
  if (error) throw new Error(error.message);
  return {
    total: count ?? 0,
    rows: (data ?? []).map((r) => ({
      id: r.id,
      kind: r.kind,
      name: r.name,
      summary: r.summary,
      cr: r.cr,
      level: r.level,
      rarity: r.rarity,
      source: r.content_sources.title,
      sourceKind: r.content_sources.kind,
    })),
  };
}

/** Every source the DM can browse: the SRD and their own books, for the book filter. */
export async function listSources() {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("content_sources")
    .select("id, title, kind")
    .order("kind")
    .order("title");
  if (error) throw new Error(error.message);
  return data ?? [];
}

export type FixPage = { pdfPage: number; bookPage: number | null; src: string };

/**
 * The kept book pages an entry's picture can be redone from: the page its picture came
 * from, and pages with pictures within one page of where the entry is printed. Only for the
 * DM's own book entries.
 */
export async function bookPagesForEntry(id: string): Promise<{ sourceId: string; pages: FixPage[] } | null> {
  const user = await getUser();
  if (!user) return null;
  const supabase = await createClient();
  const { data: e } = await supabase.from("compendium_entries").select("source_id, owner_id, data").eq("id", id).maybeSingle();
  if (!e || e.owner_id !== user.id) return null;
  const d = (e.data ?? {}) as { book_page?: unknown; pdf_page?: unknown };
  const near = (v: unknown) => (typeof v === "number" ? [v - 1, v, v + 1] : []);
  type Row = { pdf_page: number | null; book_page: number | null };
  const none = Promise.resolve({ data: [] as Row[] });
  const art = () => supabase.from("book_art").select("pdf_page, book_page");
  const [own, byPdf, byBook] = await Promise.all([
    art().eq("entry_id", id),
    // Where the importer read the entry (saved since Dec 7), else where the book prints it.
    near(d.pdf_page).length ? art().eq("source_id", e.source_id).in("pdf_page", near(d.pdf_page)) : none,
    near(d.book_page).length ? art().eq("source_id", e.source_id).in("book_page", near(d.book_page)) : none,
  ]);
  const seen = new Map<number, number | null>();
  for (const r of [...(own.data ?? []), ...(byPdf.data ?? []), ...(byBook.data ?? [])])
    if (r.pdf_page && !seen.has(r.pdf_page)) seen.set(r.pdf_page, r.book_page);
  const wanted = [...seen].slice(0, 4);
  if (!wanted.length) return { sourceId: e.source_id, pages: [] };
  const paths = wanted.map(([n]) => `${user.id}/${e.source_id}/page-${n}.webp`);
  const { data: signed } = await supabase.storage.from("book-art").createSignedUrls(paths, 3600);
  const pages = wanted.flatMap(([pdfPage, bookPage], i) => {
    const s = signed?.[i];
    return s && !s.error && s.signedUrl ? [{ pdfPage, bookPage, src: s.signedUrl }] : [];
  });
  return { sourceId: e.source_id, pages };
}
