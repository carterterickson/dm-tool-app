/**
 * Google sign-in shows only when GOOGLE_SIGN_IN=on, so the button never appears before the
 * Google provider is switched on in Supabase (Authentication > Sign In / Providers > Google).
 */
export function googleSignInEnabled() {
  return process.env.GOOGLE_SIGN_IN === "on";
}

/**
 * The "type the code" step shows only when EMAIL_CODE_SIGN_IN=on. Supabase's built-in
 * email has no code in it; the code needs custom SMTP plus the template in
 * supabase/templates/magic-link.html.
 */
export function emailCodeSignInEnabled() {
  return process.env.EMAIL_CODE_SIGN_IN === "on";
}

/**
 * The Google OAuth Client ID (public, not a secret). When set, the sign-in page uses
 * Google's own button, so the consent screen names this site instead of the
 * Supabase project URL. Unset falls back to the redirect flow.
 */
export function googleClientId(): string | null {
  const id = process.env.GOOGLE_CLIENT_ID?.trim();
  return id && id.endsWith(".apps.googleusercontent.com") ? id : null;
}

/**
 * "Join with just a name" on invite links (T-10.01.02) shows only when GUEST_JOIN=on, after
 * anonymous sign-ins are switched on in Supabase (Authentication > Sign In / Providers >
 * Allow anonymous sign-ins). Guests are real campaign members, kept on that device only.
 */
export function guestJoinEnabled() {
  return process.env.GUEST_JOIN === "on";
}
