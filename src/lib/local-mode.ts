/**
 * Local mode: the app runs on the DM's own computer against the built-in engine
 * (scripts/local/engine.mjs). No sign-in, no Supabase project, no hosting.
 * Set at build time by `pnpm local`.
 */
export const LOCAL_MODE = process.env.NEXT_PUBLIC_LOCAL_MODE === "1";

/** The cookie @supabase/ssr reads the session from: sb-<first part of the host>-auth-token. */
export function authCookieName(supabaseUrl: string): string {
  return `sb-${new URL(supabaseUrl).hostname.split(".")[0]}-auth-token`;
}

/** Cookie value in @supabase/ssr's format for a session object. */
export function encodeSessionCookie(session: unknown): string {
  const json = JSON.stringify(session);
  const b64 = btoa(String.fromCharCode(...new TextEncoder().encode(json)))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
  return `base64-${b64}`;
}
