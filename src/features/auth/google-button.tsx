"use client";

import { useEffect, useRef, useState } from "react";
import { signInWithGoogleIdToken } from "./actions";

type GsiId = {
  initialize: (o: Record<string, unknown>) => void;
  renderButton: (el: HTMLElement, o: Record<string, unknown>) => void;
};
declare global {
  interface Window {
    google?: { accounts: { id: GsiId } };
  }
}

const GSI_SRC = "https://accounts.google.com/gsi/client";

function loadGsi(): Promise<GsiId> {
  if (window.google?.accounts?.id) return Promise.resolve(window.google.accounts.id);
  return new Promise((resolve, reject) => {
    let s = document.querySelector<HTMLScriptElement>(`script[src="${GSI_SRC}"]`);
    if (!s) {
      s = document.createElement("script");
      s.src = GSI_SRC;
      s.async = true;
      document.head.appendChild(s);
    }
    s.addEventListener("load", () =>
      window.google ? resolve(window.google.accounts.id) : reject(new Error("gsi")),
    );
    s.addEventListener("error", () => reject(new Error("gsi")));
  });
}

async function sha256Hex(text: string): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, "0")).join("");
}

/**
 * Google's own "Sign in with Google" button. Google shows the site's name or
 * domain in its consent screen, not the Supabase project URL.
 */
export function GoogleButton({ clientId, next }: { clientId: string; next: string }) {
  const box = useRef<HTMLDivElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const raw = Array.from(crypto.getRandomValues(new Uint8Array(32)), (b) =>
          b.toString(16).padStart(2, "0"),
        ).join("");
        const [id, hashed] = await Promise.all([loadGsi(), sha256Hex(raw)]);
        if (cancelled || !box.current) return;
        id.initialize({
          client_id: clientId,
          nonce: hashed,
          use_fedcm_for_button: true,
          callback: async ({ credential }: { credential: string }) => {
            setBusy(true);
            setError(null);
            const res = await signInWithGoogleIdToken({ credential, nonce: raw, next });
            if (res.error) {
              setBusy(false);
              setError(res.error);
            } else {
              window.location.assign(res.next ?? "/worlds");
            }
          },
        });
        const dark = window.matchMedia("(prefers-color-scheme: dark)").matches;
        id.renderButton(box.current, {
          type: "standard",
          theme: dark ? "filled_black" : "outline",
          size: "large",
          shape: "rectangular",
          text: "continue_with",
          width: Math.min(box.current.clientWidth || 320, 400),
        });
      } catch {
        if (!cancelled) setError("Google sign-in couldn't load. Check your connection and reload.");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [clientId, next]);

  return (
    <div className="flex flex-col gap-2">
      <div ref={box} className="flex min-h-11 justify-center" aria-busy={busy} />
      {busy && <p role="status" className="text-sm text-muted">Signing in…</p>}
      {error && (
        <p role="alert" className="text-sm text-dm-only">
          {error}
        </p>
      )}
    </div>
  );
}
