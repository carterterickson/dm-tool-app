import { cookies } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";
import { createClient, getUser } from "@/lib/supabase/server";
import { safeNext, tripoReady, rapidService } from "@/features/models3d/tripo/config";
import { authorizeUrl, ensureClient } from "@/features/models3d/tripo/oauth";
import { pkce } from "@/features/models3d/tripo/pkce";
import { seal } from "@/features/models3d/tripo/seal";

/** "Connect Rapid Assets": registers the app with Rapid Assets once, then sends the DM to its sign-in page. */
export async function GET(request: NextRequest) {
  const next = safeNext(request.nextUrl.searchParams.get("next"));
  const user = await getUser();
  if (!user) return NextResponse.redirect(new URL("/login", request.url));
  const back = (error: string) => NextResponse.redirect(new URL(`${next}?rapid_error=${encodeURIComponent(error.slice(0, 200))}`, request.url));
  if (!tripoReady()) return back("The server key for 3D sign-ins isn’t set yet.");
  const redirectUri = new URL("/api/rapid/callback", request.nextUrl.origin).toString();
  try {
    const svc = rapidService();
    const clientId = await ensureClient(await createClient(), user.id, redirectUri, svc);
    const { verifier, challenge, state } = pkce();
    (await cookies()).set("rapid_oauth", seal({ verifier, state, next, user: user.id }), { httpOnly: true, secure: request.nextUrl.protocol === "https:", sameSite: "lax", path: "/api/rapid", maxAge: 600 });
    return NextResponse.redirect(authorizeUrl(clientId, redirectUri, challenge, state, svc));
  } catch (e) {
    return back(e instanceof Error ? e.message : "Couldn’t reach Rapid Assets.");
  }
}
