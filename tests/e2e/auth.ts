import { createServerClient } from "@supabase/ssr";
import type { BrowserContext } from "@playwright/test";

/**
 * Signs a test user in with a password (test-only path) and copies the
 * Supabase session cookies into the browser context.
 */
export async function signIn(context: BrowserContext, baseURL: string) {
  const email = process.env.E2E_EMAIL;
  const password = process.env.E2E_PASSWORD;
  if (!email || !password)
    throw new Error("E2E_EMAIL and E2E_PASSWORD are required");

  const jar = new Map<string, string>();
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll: () => [...jar].map(([name, value]) => ({ name, value })),
        setAll: (toSet) =>
          toSet.forEach(({ name, value }) => jar.set(name, value)),
      },
    },
  );
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) throw error;

  await context.addCookies(
    [...jar].map(([name, value]) => ({
      name,
      value,
      url: baseURL,
      sameSite: "Lax" as const,
    })),
  );
}

export const hasTestUser = Boolean(
  process.env.E2E_EMAIL && process.env.E2E_PASSWORD,
);
