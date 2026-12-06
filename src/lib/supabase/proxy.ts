import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { env } from "@/lib/env";
import { isPublicPath } from "@/lib/public-paths";
import { badIdInPath } from "@/lib/route-ids";
import { LOCAL_MODE, authCookieName, encodeSessionCookie } from "@/lib/local-mode";

/** Refreshes the Supabase session cookie and guards private routes. */
export async function updateSession(request: NextRequest) {
  let response = NextResponse.next({ request });

  const supabase = createServerClient(
    env.NEXT_PUBLIC_SUPABASE_URL,
    env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll: (toSet) => {
          toSet.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          toSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options),
          );
        },
      },
    },
  );

  const { data } = await supabase.auth.getClaims();
  const signedIn = Boolean(data?.claims);
  const { pathname } = request.nextUrl;

  // Local mode has one DM and no sign-in: ask the built-in engine for the session and come back.
  if (LOCAL_MODE && !signedIn && !pathname.startsWith("/api/")) {
    const session = await fetch(`${env.NEXT_PUBLIC_SUPABASE_URL}/__session`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => null);
    if (session) {
      const url = request.nextUrl.clone();
      if (pathname === "/" || pathname === "/login") {
        url.pathname = "/worlds";
        url.search = "";
      }
      const back = NextResponse.redirect(url);
      back.cookies.set(authCookieName(env.NEXT_PUBLIC_SUPABASE_URL), encodeSessionCookie(session), {
        path: "/",
        sameSite: "lax",
        httpOnly: false,
        maxAge: 60 * 60 * 24 * 365,
      });
      return back;
    }
  }

  if (!signedIn && !isPublicPath(pathname)) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.search = `?next=${encodeURIComponent(pathname + request.nextUrl.search)}`;
    return NextResponse.redirect(url);
  }
  if (signedIn && (pathname === "/" || pathname === "/login")) {
    const url = request.nextUrl.clone();
    url.pathname = "/worlds";
    url.search = "";
    return NextResponse.redirect(url);
  }
  if (badIdInPath(pathname)) {
    // No route has this path, so Next renders the "Not found" page with a 404.
    const notFound = NextResponse.rewrite(new URL("/_not-a-page", request.url));
    response.cookies.getAll().forEach((c) => notFound.cookies.set(c));
    return notFound;
  }
  return response;
}
