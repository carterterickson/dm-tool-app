import { cookies } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";
import { createClient, getUser } from "@/lib/supabase/server";
import { finishSignIn } from "@/features/models3d/tripo/oauth";
import { unseal } from "@/features/models3d/tripo/seal";

/** Tripo sends the DM back here after they approve the app. */
export async function GET(request: NextRequest) {
  const jar = await cookies();
  const saved = unseal<{ verifier: string; state: string; next: string; user: string }>(jar.get("tripo_oauth")?.value ?? "");
  jar.delete({ name: "tripo_oauth", path: "/api/tripo" });
  const next = saved?.next ?? "/worlds";
  const go = (q: string) => NextResponse.redirect(new URL(`${next}?${q}`, request.url));
  const user = await getUser();
  if (!user) return NextResponse.redirect(new URL("/login", request.url));
  const p = request.nextUrl.searchParams;
  if (p.get("error")) return go(`tripo_error=${encodeURIComponent((p.get("error_description") || "Tripo sign-in was cancelled.").slice(0, 200))}`);
  const code = p.get("code");
  if (!saved || !code || p.get("state") !== saved.state || saved.user !== user.id) return go(`tripo_error=${encodeURIComponent("The sign-in expired. Try Connect Tripo again.")}`);
  try {
    await finishSignIn(await createClient(), user.id, code, saved.verifier);
    return go("tripo=connected");
  } catch (e) {
    return go(`tripo_error=${encodeURIComponent((e instanceof Error ? e.message : "Tripo sign-in failed.").slice(0, 200))}`);
  }
}
