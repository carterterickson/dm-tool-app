"use client";

import { useState, useTransition } from "react";
import { buttonQuiet, input } from "@/components/ui/styles";
import { browserClient } from "@/lib/supabase/browser";
import { useHydrated } from "@/lib/use-hydrated";
import type { JoinState } from "./actions";

/**
 * Join with just a name (T-10.01.02): signs in as an anonymous Supabase user on this device,
 * then joins like anyone else, so RLS treats the guest as an ordinary member. Good for a TV,
 * a shared tablet, or a player who won't make an account.
 */
export function GuestJoin({ token, join }: { token: string; join: (prev: JoinState, form: FormData) => Promise<JoinState> }) {
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const hydrated = useHydrated();

  const go = () =>
    start(async () => {
      setError(null);
      const { error: authError } = await browserClient().auth.signInAnonymously({ options: { data: { display_name: name } } });
      if (authError) {
        setError("Joining without an account is switched off. Sign in instead.");
        return;
      }
      const form = new FormData();
      form.set("token", token);
      form.set("name", name);
      const res = await join({}, form);
      if (res?.error) setError(res.error);
    });

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (name.trim()) go();
      }}
      className="flex flex-col gap-3"
    >
      <label htmlFor="guest-name" className="text-sm font-medium">
        Join with just your first name
      </label>
      <p id="guest-name-hint" className="-mt-2 text-sm text-muted">Your real name, not your character&apos;s. You pick your character next.</p>
      <input id="guest-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={60} placeholder="e.g. Jess" autoComplete="given-name" aria-describedby="guest-name-hint" className={input} />
      <button className={buttonQuiet} disabled={pending || !hydrated || !name.trim()}>
        {pending ? "Joining…" : "Join without an account"}
      </button>
      <p className="text-xs text-muted">Guests stay signed in on this device only. If you make an account later, ask your DM for a new invite: guest notes and access don&apos;t carry over.</p>
      {error && (
        <p role="alert" className="text-sm text-dm-only">
          {error}
        </p>
      )}
    </form>
  );
}
