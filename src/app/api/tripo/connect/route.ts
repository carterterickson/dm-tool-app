import { cookies } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";
import { createClient, getUser } from "@/lib/supabase/server";
import { safeNext, tripoReady } from "@/features/models3d/tripo/config";
import { authorizeUrl, ensureClient } from "@/features/models3d/tripo/oauth";
import { pkce } from "@/features/models3d/tripo/pkce";
import { seal } from "@/features/models3d/tripo/seal";

/** "Connect Tripo": registers the app with Tripo once, then sends the DM to Tripo's sign-in page. */
export async function GET(request: NextRequest) {
  const next = safeNext(request.nextUrl.searchParams.get("next"));
  const user = await getUser();
  if (!user) return NextResponse.redirect(new URL("/login", request.url));
  const back = (error: string) => NextResponse.redirect(new URL(`${next}?tripo_error=${encodeURIComponent(error.slice(0, 200))}`, request.url));
  if (!tripoReady()) return back("Tripo isn't set up on the server yet.");
  const redirectUri = new URL("/api/tripo/callback", request.nextUrl.origin).toString();
  try {
    const clientId = await ensureClient(await createClient(), user.id, redirectUri);
    const { verifier, challenge, state } = pkce();
    (await cookies()).set("tripo_oauth", seal({ verifier, state, next, user: user.id }), { httpOnly: true, secure: request.nextUrl.protocol === "https:", sameSite: "lax", path: "/api/tripo", maxAge: 600 });
    return NextResponse.redirect(authorizeUrl(clientId, redirectUri, challenge, state));
  } catch (e) {
    return back(e instanceof Error ? e.message : "Couldn't reach Tripo.");
  }
}
