"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { safeNext } from "@/lib/safe-next";
import { cleanCode } from "./code";

export type LoginState = {
  status: "idle" | "sent" | "error";
  message?: string;
  email?: string;
};

export async function sendMagicLink(
  _prev: LoginState,
  form: FormData,
): Promise<LoginState> {
  const email = z.email().safeParse(form.get("email"));
  if (!email.success)
    return { status: "error", message: "Enter a valid email address." };

  const origin = (await headers()).get("origin") ?? "";
  const next = safeNext(form.get("next")?.toString());
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithOtp({
    email: email.data,
    options: {
      emailRedirectTo: `${origin}/auth/callback?next=${encodeURIComponent(next)}`,
    },
  });
  if (error) return { status: "error", message: error.message };
  return {
    status: "sent",
    email: email.data,
    message: `Check ${email.data} for a sign-in email.`,
  };
}

export type CodeState = { status: "idle" | "error"; message?: string };

/**
 * Sign in with the code from the email. Works on any device, unlike the link,
 * which only works in the browser that asked for it.
 */
export async function verifyEmailCode(
  _prev: CodeState,
  form: FormData,
): Promise<CodeState> {
  const email = z.email().safeParse(form.get("email"));
  const token = cleanCode(form.get("code")?.toString());
  if (!email.success || !token)
    return { status: "error", message: "Enter the code from the email." };

  const supabase = await createClient();
  const { error } = await supabase.auth.verifyOtp({
    email: email.data,
    token,
    type: "email",
  });
  if (error)
    return {
      status: "error",
      message: "That code didn't work or has expired. Send a new email.",
    };
  redirect(safeNext(form.get("next")?.toString()));
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}

/**
 * Finish Google's own sign-in button (Google Identity Services). The popup is
 * Google's, so the consent screen names this site instead of the Supabase
 * project URL.
 */
export async function signInWithGoogleIdToken(input: {
  credential: string;
  nonce: string;
  next?: string;
}): Promise<{ error?: string; next?: string }> {
  const credential = z.string().min(20).max(8000).safeParse(input.credential);
  const nonce = z.string().min(16).max(200).safeParse(input.nonce);
  if (!credential.success || !nonce.success)
    return { error: "Google sign-in didn't work. Try again." };
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithIdToken({
    provider: "google",
    token: credential.data,
    nonce: nonce.data,
  });
  if (error) return { error: "Google sign-in didn't work. Try again." };
  return { next: safeNext(input.next) };
}
