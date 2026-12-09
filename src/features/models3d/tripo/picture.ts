import "server-only";
import type { requireUser } from "@/features/worlds/data";
import { refPictures, type Answers } from "../catalog";

type Client = Awaited<ReturnType<typeof requireUser>>["supabase"];

// Which picture Tripo builds from (Carter, Dec 8, note #474). Tripo's picture-to-3D step reads no
// words, so the picture is everything: a concept picture painted from the whole brief first, then
// the entry's own portrait, then the first reference picture. The app's sample placeholder art is
// never sent: it is a few flat shapes, and Tripo built exactly that.

export type PictureKind = "concept" | "portrait" | "reference";
export type TripoPicture = { kind: PictureKind; path: string; mime: string; assetId: string | null };

export const PICTURE_LABEL: Record<PictureKind, string> = {
  concept: "the concept picture",
  portrait: "the entry’s portrait",
  reference: "the first reference picture",
};

/** Tags on a request's concept pictures in Assets (Assets is DM-only by RLS). */
export const conceptTags = (requestId: string) => ["concept", `req:${requestId}`];

/** The sample world's placeholder art is tagged "sample"; it never goes to Tripo. */
export const isPlaceholder = (tags: string[] | null | undefined) => (tags ?? []).includes("sample");

export async function latestConcept(supabase: Client, requestId: string): Promise<TripoPicture | null> {
  const { data } = await supabase.from("assets").select("id, path, mime").contains("tags", conceptTags(requestId)).order("created_at", { ascending: false }).limit(1).maybeSingle();
  return data?.path ? { kind: "concept", path: data.path, mime: data.mime ?? "image/jpeg", assetId: data.id } : null;
}

async function entryPortrait(supabase: Client, entityId: string): Promise<TripoPicture | null> {
  const { data: link } = await supabase.from("asset_links").select("asset_id").eq("entity_id", entityId).eq("role", "portrait").limit(1).maybeSingle();
  if (!link) return null;
  const { data: a } = await supabase.from("assets").select("id, path, mime, tags").eq("id", link.asset_id).maybeSingle();
  if (!a?.path || !(a.mime ?? "").startsWith("image/") || isPlaceholder(a.tags)) return null;
  return { kind: "portrait", path: a.path, mime: a.mime ?? "image/webp", assetId: a.id };
}

/** The picture a "from a picture" try uses, or null when Tripo should build from words. */
export async function tripoPicture(supabase: Client, req: { id: string; entity_id: string | null }, answers: Answers): Promise<TripoPicture | null> {
  const concept = await latestConcept(supabase, req.id);
  if (concept) return concept;
  const portrait = req.entity_id ? await entryPortrait(supabase, req.entity_id) : null;
  if (portrait) return portrait;
  const ref = refPictures(answers)[0];
  if (!ref) return null;
  const mime = ref.endsWith(".png") ? "image/png" : ref.endsWith(".jpg") ? "image/jpeg" : "image/webp";
  return { kind: "reference", path: ref, mime, assetId: null };
}
