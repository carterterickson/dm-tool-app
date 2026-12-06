import { type NextRequest } from "next/server";
import { currentReviewConfig, isReviewer } from "@/features/review/config";
import { shotRepoPath } from "@/features/review/format";
import { github } from "@/features/review/github";
import { getUser } from "@/lib/supabase/server";

/** Serves a review screenshot from the private repo to the reviewer only. */
export async function GET(req: NextRequest) {
  const cfg = currentReviewConfig();
  const user = await getUser();
  if (!isReviewer(cfg, user?.email)) return new Response("Not found", { status: 404 });
  const path = shotRepoPath(req.nextUrl.searchParams.get("path") ?? "", cfg.repo);
  if (!path) return new Response("Bad path", { status: 400 });
  const file = await github(cfg).getShot(path);
  if (!file) return new Response("Not found", { status: 404 });
  const type = path.endsWith(".png") ? "image/png" : path.endsWith(".webp") ? "image/webp" : "image/jpeg";
  return new Response(Buffer.from(file.content, "base64"), {
    headers: { "Content-Type": type, "Cache-Control": "private, max-age=86400, immutable" },
  });
}
