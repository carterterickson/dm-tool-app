import type { Metadata } from "next";
import { buttonQuiet } from "@/components/ui/styles";
import { GoogleButton } from "@/features/auth/google-button";
import { LoginForm } from "@/features/auth/login-form";
import { signInWithGoogle } from "@/features/players/actions";
import { emailCodeSignInEnabled, googleClientId, googleSignInEnabled } from "@/lib/auth-options";
import { safeNext } from "@/lib/safe-next";
import { pageTitle } from "@/lib/site";

export const metadata: Metadata = { title: pageTitle("Sign in") };

// Render on the server per request (no streamed fallback), so the form a
// visitor sees is the form that submits, even before JavaScript loads.
export const instant = false;

// Signed-in visitors are sent to /worlds by the proxy.
export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const params = await searchParams;
  const next = safeNext(
    typeof params.next === "string" ? params.next : undefined,
  );
  return (
    <main className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center gap-6 px-4 py-16">
      <div className="flex flex-col gap-2">
        <h1 className="text-3xl font-semibold tracking-tight">Sign in</h1>
        <p className="text-muted">
          We&apos;ll email you a link. No password needed.
        </p>
      </div>
      {params.error === "link" && (
        <p role="alert" className="text-sm text-dm-only">
          That link didn&apos;t work or has expired. Send a new one.
        </p>
      )}
      {params.error === "google" && (
        <p role="alert" className="text-sm text-dm-only">
          Google sign-in didn&apos;t work. Use the email link instead.
        </p>
      )}
      <LoginForm next={next} withCode={emailCodeSignInEnabled()} />
      {googleSignInEnabled() && (
        <div className="flex flex-col gap-3">
          <div className="flex items-center gap-3 text-sm text-muted" aria-hidden>
            <span className="h-px flex-1 bg-border" />
            or
            <span className="h-px flex-1 bg-border" />
          </div>
          {googleClientId() ? (
            <GoogleButton clientId={googleClientId()!} next={next} />
          ) : (
            <form action={signInWithGoogle}>
              <input type="hidden" name="next" value={next} />
              <button className={`${buttonQuiet} w-full`}>Continue with Google</button>
            </form>
          )}
        </div>
      )}
    </main>
  );
}
