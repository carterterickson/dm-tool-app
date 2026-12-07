"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient, getUser } from "@/lib/supabase/server";
import type { Json } from "@/lib/supabase/types";
import { safeImage } from "@/features/compendium/entry";

const title = z.string().trim().min(1).max(200);

/** A private source for one of the DM's own books. Only its owner can see it (RLS). */
export async function createBookSource(
  rawTitle: string,
): Promise<{ id: string; title: string } | { error: string }> {
  const parsed = title.safeParse(rawTitle);
  if (!parsed.success) return { error: "Give the book a name." };
  const user = await getUser();
  if (!user) return { error: "Sign in first." };
  const slug = parsed.data
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
  const key = `book-${slug || "untitled"}-${crypto.randomUUID().slice(0, 8)}`;
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("content_sources")
    .insert({
      key,
      title: parsed.data,
      kind: "private",
      license: "Personal copy. Private to its owner; not redistributed.",
      owner_id: user.id,
    })
    .select("id, title")
    .single();
  if (error) return { error: error.message };
  revalidatePath("/library");
  return data;
}

/**
 * The DM's Homebrew list: one homebrew source they own, made on first use. Workshop saves go
 * here, never into an imported book, so homebrew can't be mistaken for official content.
 */
async function homebrewSourceId(): Promise<string | { error: string }> {
  const user = await getUser();
  if (!user) return { error: "Sign in first." };
  const supabase = await createClient();
  const { data: found, error: findError } = await supabase
    .from("content_sources")
    .select("id")
    .eq("kind", "homebrew")
    .eq("owner_id", user.id)
    .order("imported_at", { ascending: true })
    .limit(1);
  if (findError) return { error: findError.message };
  if (found?.length) return found[0].id;
  const { data, error } = await supabase
    .from("content_sources")
    .insert({
      key: `homebrew-${user.id.slice(0, 8)}-${crypto.randomUUID().slice(0, 8)}`,
      title: "Homebrew",
      kind: "homebrew",
      license: "Your own homebrew. Private to you.",
      owner_id: user.id,
    })
    .select("id")
    .single();
  if (error) return { error: error.message };
  return data.id;
}

/** Save a workshop monster, spell or item to the DM's Homebrew list. */
export async function saveHomebrew(
  kind: "creature" | "spell" | "magic_item",
  item: unknown,
): Promise<{ id: string } | { error: string }> {
  if (item && typeof item === "object" && "image" in item) {
    const image = (item as { image?: unknown }).image;
    if (
      image !== undefined &&
      image !== null &&
      image !== "" &&
      !safeImage(image)
    )
      return {
        error:
          "That picture is too big or not an image. Try a smaller JPEG, PNG or WebP.",
      };
    if (!safeImage(image)) {
      const { image: _drop, ...rest } = item as Record<string, unknown>;
      void _drop;
      item = rest;
    }
  }
  const source = await homebrewSourceId();
  if (typeof source !== "string") return source;
  if (kind === "creature") return saveCreature(source, item);
  if (kind === "spell") return saveSpell(source, item);
  return saveItem(source, item);
}

const monster = z
  .object({
    name: z.string().trim().min(1).max(200),
  })
  .passthrough();

/** Save one reviewed stat block into a book the DM owns. */
export async function saveCreature(
  sourceId: string,
  item: unknown,
): Promise<{ id: string } | { error: string }> {
  const src = z.uuid().safeParse(sourceId);
  const parsed = monster.safeParse(item);
  if (!src.success) return { error: "Pick a book first." };
  if (!parsed.success) return { error: "The stat block needs a name." };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("save_creature", {
    p_source_id: src.data,
    p_item: parsed.data as Json,
  });
  if (error) return { error: error.message };
  revalidatePath("/library");
  return { id: data };
}

/** The SRD 5.2.1's own block for a creature of this name, to cross-check an import. */
export async function getSrdReference(
  name: string,
): Promise<Record<string, unknown> | null> {
  const n = name.trim();
  if (!n || n.length > 100) return null;
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("compendium_entries")
    .select("data, content_sources!inner(key)")
    .eq("kind", "creature")
    .eq("content_sources.key", "srd-5.2.1")
    .ilike("name", n.replace(/[%_\\]/g, ""))
    .limit(1);
  if (error || !data?.length) return null;
  return data[0].data as Record<string, unknown>;
}

const spell = z
  .object({
    name: z.string().trim().min(1).max(200),
    level: z.number().int().min(0).max(9),
    school: z.string().min(1).max(40),
  })
  .passthrough();

/** Save one reviewed spell into a book the DM owns. */
export async function saveSpell(
  sourceId: string,
  item: unknown,
): Promise<{ id: string } | { error: string }> {
  const src = z.uuid().safeParse(sourceId);
  const parsed = spell.safeParse(item);
  if (!src.success) return { error: "Pick a book first." };
  if (!parsed.success)
    return { error: "The spell needs a name, level and school." };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("save_entry", {
    p_source_id: src.data,
    p_kind: "spell",
    p_item: parsed.data as Json,
  });
  if (error) return { error: error.message };
  revalidatePath("/library");
  return { id: data };
}

const magicItem = z
  .object({
    name: z.string().trim().min(1).max(200),
    category: z.string().min(1).max(200),
    rarity: z.string().min(1).max(200),
  })
  .passthrough();

/** Save one reviewed magic item into a book the DM owns. */
export async function saveItem(
  sourceId: string,
  item: unknown,
): Promise<{ id: string } | { error: string }> {
  const src = z.uuid().safeParse(sourceId);
  const parsed = magicItem.safeParse(item);
  if (!src.success) return { error: "Pick a book first." };
  if (!parsed.success)
    return { error: "The item needs a name, type and rarity." };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("save_entry", {
    p_source_id: src.data,
    p_kind: "magic_item",
    p_item: parsed.data as Json,
  });
  if (error) return { error: error.message };
  revalidatePath("/library");
  return { id: data };
}

/** The SRD 5.2.1's own entry of this kind and name, to cross-check an import. */
export async function getSrdEntry(
  kind: "creature" | "spell" | "magic_item",
  name: string,
): Promise<Record<string, unknown> | null> {
  const n = name.trim();
  if (!n || n.length > 100) return null;
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("compendium_entries")
    .select("data, content_sources!inner(key)")
    .eq("kind", kind)
    .eq("content_sources.key", "srd-5.2.1")
    .ilike("name", n.replace(/[%_\\]/g, ""))
    .limit(1);
  if (error || !data?.length) return null;
  return data[0].data as Record<string, unknown>;
}

const queued = z.object({
  sourceId: z.uuid(),
  kind: z.enum(["creature", "spell", "magic_item"]),
  name: z.string().trim().min(1).max(200),
  pdfPage: z.number().int().positive().nullable(),
  bookPage: z.number().int().positive().nullable(),
  item: z.record(z.string(), z.unknown()),
  issues: z.array(z.string().max(500)).max(100),
  reads: z.record(z.string(), z.unknown()),
  image: z
    .string()
    .max(599_000)
    .startsWith("data:image/jpeg;base64,")
    .nullable(),
});

/** Put an entry the importer couldn't prove into the DM's review queue. */
export async function queueEntry(
  entry: z.input<typeof queued>,
): Promise<{ id: string } | { error: string }> {
  const parsed = queued.safeParse(entry);
  if (!parsed.success) return { error: "That entry couldn't be queued." };
  const e = parsed.data;
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("import_queue")
    .insert({
      source_id: e.sourceId,
      kind: e.kind,
      name: e.name,
      pdf_page: e.pdfPage,
      book_page: e.bookPage,
      item: e.item as Json,
      issues: e.issues,
      reads: e.reads as Json,
      image: e.image,
    })
    .select("id")
    .single();
  if (error) return { error: error.message };
  revalidatePath("/library/queue");
  return { id: data.id };
}

/** Save a queued entry the DM has settled, or set it aside. */
export async function resolveQueued(
  id: string,
  action: "save" | "dismiss",
  item?: unknown,
): Promise<{ ok: true } | { error: string }> {
  const qid = z.uuid().safeParse(id);
  if (!qid.success) return { error: "Unknown entry." };
  const supabase = await createClient();
  const { data: row, error: readError } = await supabase
    .from("import_queue")
    .select("source_id, kind, reads")
    .eq("id", qid.data)
    .single();
  if (readError || !row) return { error: "That entry is gone." };
  if (action === "save") {
    // Art the importer found beside this entry goes onto it, unless the DM gave it one.
    const picture = safeImage(
      (row.reads as Record<string, unknown> | null)?.picture,
    );
    if (
      picture &&
      item &&
      typeof item === "object" &&
      !safeImage((item as Record<string, unknown>).image)
    )
      item = { ...(item as Record<string, unknown>), image: picture };
    const res =
      row.kind === "creature"
        ? await saveCreature(row.source_id, item)
        : row.kind === "spell"
          ? await saveSpell(row.source_id, item)
          : await saveItem(row.source_id, item);
    if ("error" in res) return res;
    await supabase
      .from("book_art")
      .update({ entry_id: res.id, queue_id: null })
      .eq("queue_id", qid.data);
  }
  const { error } = await supabase
    .from("import_queue")
    .update({ status: action === "save" ? "saved" : "dismissed" })
    .eq("id", qid.data);
  if (error) return { error: error.message };
  revalidatePath("/library/queue");
  return { ok: true };
}

export type LibraryHit = {
  id: string;
  kind: "creature" | "spell" | "magic_item";
  name: string;
  summary: string;
};

/**
 * Library entries for the wiki's @-mention menu (T-12.10): creatures, spells and items
 * whose names match, one per name and kind, the DM's own book first. RLS limits rows to
 * the SRD and the DM's own books.
 */
export async function searchLibrary(raw: string): Promise<LibraryHit[]> {
  const q = z.string().trim().min(2).max(60).safeParse(raw);
  if (!q.success) return [];
  if (!(await getUser())) return [];
  const supabase = await createClient();
  const { data } = await supabase.rpc("search_compendium", {
    q: q.data,
    kinds: ["creature", "spell", "magic_item"],
    max_results: 12,
  });
  const out = new Map<string, LibraryHit & { own: boolean }>();
  for (const r of data ?? []) {
    const key = `${r.kind}:${r.name.toLowerCase()}`;
    const own = r.source_key !== "srd-5.2.1";
    const had = out.get(key);
    if (!had || (own && !had.own))
      out.set(key, {
        id: r.id,
        kind: r.kind as LibraryHit["kind"],
        name: r.name,
        summary: r.summary,
        own,
      });
  }
  return [...out.values()].slice(0, 5).map((h) => ({
    id: h.id,
    kind: h.kind,
    name: h.name,
    summary: h.summary,
  }));
}

const bookArt = z.object({
  id: z.uuid(),
  sourceId: z.uuid(),
  path: z.string().regex(/^[0-9a-f-]{36}\/[0-9a-f-]{36}\/[0-9a-f-]{36}\.webp$/),
  title: z.string().trim().min(1).max(200),
  pdfPage: z.number().int().positive(),
  bookPage: z.number().int().positive().nullable(),
  width: z.number().int().min(1).max(10000),
  height: z.number().int().min(1).max(10000),
  bytes: z.number().int().min(0).max(5_242_880),
  entryId: z.uuid().nullable(),
  queueId: z.uuid().nullable(),
  /** A small copy for the entry itself (its Library page and stat block). */
  picture: z.string().max(400_000).nullable(),
  /** Redone by hand: replace this page's picture of the same name, and the entry's picture. */
  replace: z.boolean().default(false),
});

/**
 * Record a picture the importer cut out of a book (the browser already put the file in
 * Storage) and give it to its entry, unless the entry already has a picture. A queued entry
 * keeps it until the DM saves it. Returns "duplicate" when this page's picture was already kept.
 */
export async function recordBookArt(
  input: z.input<typeof bookArt>,
): Promise<{ ok: true } | { duplicate: true } | { error: string }> {
  const parsed = bookArt.safeParse(input);
  if (!parsed.success) return { error: "That picture couldn't be kept." };
  const a = parsed.data;
  const user = await getUser();
  if (!user) return { error: "Sign in first." };
  if (!a.path.startsWith(`${user.id}/${a.sourceId}/`))
    return { error: "That picture couldn't be kept." };
  const supabase = await createClient();
  if (a.replace) {
    // The old crop of this picture (same page, same name) goes; the new file takes its row.
    const { data: old } = await supabase
      .from("book_art")
      .select("id, path")
      .eq("source_id", a.sourceId)
      .eq("pdf_page", a.pdfPage)
      .eq("title", a.title)
      .maybeSingle();
    if (old) {
      await supabase.from("book_art").delete().eq("id", old.id);
      await supabase.storage.from("book-art").remove([old.path]);
    }
  }
  const { error } = await supabase.from("book_art").insert({
    id: a.id,
    source_id: a.sourceId,
    path: a.path,
    title: a.title,
    pdf_page: a.pdfPage,
    book_page: a.bookPage,
    width: a.width,
    height: a.height,
    bytes: a.bytes,
    entry_id: a.entryId,
    queue_id: a.queueId,
  });
  if (error)
    return error.code === "23505"
      ? { duplicate: true }
      : { error: error.message };
  const picture = safeImage(a.picture);
  if (picture && a.entryId) {
    const { data: e } = await supabase
      .from("compendium_entries")
      .select("data")
      .eq("id", a.entryId)
      .single();
    const data = (e?.data ?? null) as Record<string, unknown> | null;
    if (data && (a.replace || !safeImage(data.image)))
      await supabase
        .from("compendium_entries")
        .update({ data: { ...data, image: picture } as Json })
        .eq("id", a.entryId);
  }
  if (picture && a.queueId) {
    const { data: q } = await supabase
      .from("import_queue")
      .select("reads")
      .eq("id", a.queueId)
      .single();
    const reads = (q?.reads ?? {}) as Record<string, unknown>;
    if (!safeImage(reads.picture))
      await supabase
        .from("import_queue")
        .update({ reads: { ...reads, picture } as Json })
        .eq("id", a.queueId);
  }
  revalidatePath("/library");
  return { ok: true };
}
