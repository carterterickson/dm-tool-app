import { NextResponse, type NextRequest } from "next/server";
import { createClient, getUser } from "@/lib/supabase/server";
import { samplePath } from "@/features/sample/links";
import { SAMPLE_MARKER } from "@/features/sample/marker";

/** Opens a place in the DM's sample world by name (see features/sample/links.ts). */
export async function GET(request: NextRequest, { params }: { params: Promise<{ path?: string[] }> }) {
  // Redirect on the host the browser used (request.url can name the server's own host).
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host") ?? request.nextUrl.host;
  const proto = request.headers.get("x-forwarded-proto") ?? request.nextUrl.protocol.replace(":", "");
  const go = (to: string) => NextResponse.redirect(new URL(to, `${proto}://${host}`), 307);
  if (!(await getUser())) return go(`/login?next=${encodeURIComponent(request.nextUrl.pathname)}`);
  const supabase = await createClient();
  const { data: world } = await supabase.from("worlds").select("id, campaigns(id)").eq("summary", SAMPLE_MARKER).limit(1).maybeSingle();
  const campaignId = world?.campaigns[0]?.id;
  if (!world || !campaignId) return go("/worlds?sample_needed=1");
  const [sessions, entities, maps, requests] = await Promise.all([
    supabase.from("sessions").select("id, number").eq("campaign_id", campaignId),
    supabase.from("entities").select("id, name").eq("world_id", world.id),
    supabase.from("maps").select("id, name").eq("world_id", world.id),
    supabase.from("model_requests").select("id, entity_id, medium").eq("world_id", world.id).order("created_at", { ascending: false }).limit(200),
  ]);
  const path = samplePath((await params).path ?? [], {
    worldId: world.id, campaignId, sessions: sessions.data ?? [], entities: entities.data ?? [], maps: maps.data ?? [],
    requests: (requests.data ?? []).map((x) => ({ id: x.id, entityId: x.entity_id, medium: x.medium })),
  });
  // ?step=… comes along, so a link can still open one step (lib/step-link.ts).
  const step = request.nextUrl.searchParams.get("step");
  return go(path ? (step ? `${path}?step=${encodeURIComponent(step)}#step=${encodeURIComponent(step)}` : path) : `/w/${world.id}/c/${campaignId}?sample_missing=1`);
}
