import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { cache } from "react";
import { connection } from "next/server";
import { env } from "@/lib/env";
import type { Database } from "./types";

/**
 * One Supabase client per request. React's cache() hands every caller in the same
 * render the same client, so a page that reads five tables still loads the session once.
 */
export const createClient = cache(async () => {
  // Supabase reads Date.now() while loading the session. Under Cache Components a runtime
  // prerender (partial prefetch) treats that as unstable and logs an error, so render
  // everything that touches auth at request time only.
  await connection();
  const cookieStore = await cookies();
  return createServerClient<Database>(
    env.NEXT_PUBLIC_SUPABASE_URL,
    env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    {
      cookies: {
        getAll: () => cookieStore.getAll(),
        setAll: (toSet) => {
          try {
            toSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options),
            );
          } catch {
            // Called from a Server Component; the proxy refreshes the session instead.
          }
        },
      },
    },
  );
});

export type SignedInUser = { id: string; email: string | undefined };

/**
 * The signed-in user, or null. Checks the session token's signature against the
 * project's public signing key (cached), so it costs no trip to the auth server.
 * Postgres RLS reads the same token, so this trusts nothing extra. Once per request.
 */
export const getUser = cache(async (): Promise<SignedInUser | null> => {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (!claims?.sub) return null;
  return { id: claims.sub, email: typeof claims.email === "string" ? claims.email : undefined };
});
