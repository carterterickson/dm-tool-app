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
    if (image !== undefined && image !== null && image !== "" && !safeImage(image)) return { error: "That picture is too big or not an image. Try a smaller JPEG, PNG or WebP." };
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
    .select("source_id, kind")
    .eq("id", qid.data)
    .single();
  if (readError || !row) return { error: "That entry is gone." };
  if (action === "save") {
    const res =
      row.kind === "creature"
        ? await saveCreature(row.source_id, item)
        : row.kind === "spell"
          ? await saveSpell(row.source_id, item)
          : await saveItem(row.source_id, item);
    if ("error" in res) return res;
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
