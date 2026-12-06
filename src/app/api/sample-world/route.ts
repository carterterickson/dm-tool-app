import { NextResponse, type NextRequest } from "next/server";
import { createClient, getUser } from "@/lib/supabase/server";
import { loadSampleWorld } from "@/features/sample/load";

// Pictures are read from src/features/sample/art (see next.config.ts outputFileTracingIncludes).
export const maxDuration = 60;

/** Load (or reset) the sample world, then open its campaign. Posted by a plain form. */
export async function POST(request: NextRequest) {
  const origin = request.headers.get("origin");
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  if (origin && new URL(origin).host !== host) return new NextResponse("Wrong origin", { status: 403 });
  const user = await getUser();
  if (!user) return NextResponse.redirect(new URL("/login", origin ?? request.url), 303);
  try {
    const { worldId, campaignId } = await loadSampleWorld(await createClient(), user.id);
    return NextResponse.redirect(new URL(`/w/${worldId}/c/${campaignId}`, origin ?? request.url), 303);
  } catch (e) {
    const message = e instanceof Error ? e.message : "Unknown error";
    return NextResponse.redirect(new URL(`/worlds?sample_error=${encodeURIComponent(message.slice(0, 200))}`, origin ?? request.url), 303);
  }
}
