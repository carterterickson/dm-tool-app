import { NextResponse, type NextRequest } from "next/server";
import { NEW_PLAYER, PREVIEW_COOKIE, pcPreviewId, playerCampaign, roster, unplayedPcs } from "@/features/players/data";

/**
 * "Preview as a player" (Carter's pick A, Dec 7): /play/<c>/preview?as=<userId|new|pc:<entityId>> starts browsing the
 * whole portal as that player; ?exit=1 ends it and goes back to the DM's Players page. Only the
 * campaign's DM can start one. The cookie is scoped to /play/<c>, so DM pages never read it.
 */
export async function GET(request: NextRequest, ctx: RouteContext<"/play/[campaignId]/preview">) {
  const { campaignId } = await ctx.params;
  const url = request.nextUrl;
  const campaign = await playerCampaign(campaignId).catch(() => null);
  if (!campaign?.isDm) return NextResponse.redirect(new URL(`/play/${campaignId}`, url.origin));
  const path = `/play/${campaignId}`;
  // ?as=new previews as "A new player" (works before anyone has joined).
  // ?as=pc previews as the first character nobody plays yet, so there's a sheet to see; else "A new player".
  const asked = url.searchParams.get("as") ?? "";
  const open = await unplayedPcs(campaignId).catch(() => []);
  const as = asked === "new" ? NEW_PLAYER : asked === "pc" ? (open[0] ? pcPreviewId(open[0].id) : NEW_PLAYER) : asked;
  if (url.searchParams.has("exit") || !as) {
    const back = NextResponse.redirect(new URL(`/w/${campaign.worldId}/c/${campaignId}/players`, url.origin));
    back.cookies.set(PREVIEW_COOKIE, "", { path, maxAge: 0 });
    return back;
  }
  const people = await roster(campaignId).catch(() => []);
  // ?as=pc:<id>: a character nobody plays yet, so the DM sees its sheet as the player would (#390).
  const isPc = open.some((x) => pcPreviewId(x.id) === as);
  if (as !== NEW_PLAYER && !isPc && !people.some((p) => p.user_id === as && (p.role === "player" || p.role === "viewer"))) return NextResponse.redirect(new URL(`/w/${campaign.worldId}/c/${campaignId}/players`, url.origin));
  // Land on the page the DM came from (e.g. Character), never outside this campaign's portal.
  const to = url.searchParams.get("to") ?? "";
  const land = /^\/[a-z]+$/.test(to) ? path + to : path;
  const go = NextResponse.redirect(new URL(land, url.origin));
  go.cookies.set(PREVIEW_COOKIE, as, { path, httpOnly: true, sameSite: "lax", secure: url.protocol === "https:", maxAge: 60 * 60 * 8 });
  return go;
}
