"use client";

import { useActionState } from "react";
import { button, input } from "@/components/ui/styles";
import { useHydrated } from "@/lib/use-hydrated";
import type { JoinState } from "./actions";

export function JoinForm({
  token,
  defaultName,
  join,
}: {
  token: string;
  defaultName: string;
  join: (prev: JoinState, form: FormData) => Promise<JoinState>;
}) {
  const [state, action, pending] = useActionState<JoinState, FormData>(join, {});
  const hydrated = useHydrated();
  return (
    <form action={action} className="flex flex-col gap-3">
      <input type="hidden" name="token" value={token} />
      <label htmlFor="name" className="text-sm font-medium">
        Your first name
      </label>
      {/* Real names sit next to character names everywhere (first-time review, choice 7 note). */}
      <p id="name-hint" className="-mt-2 text-sm text-muted">Your real name, not your character&apos;s. You pick your character next.</p>
      <input id="name" name="name" defaultValue={defaultName} maxLength={60} autoComplete="given-name" placeholder="e.g. Jess" aria-describedby="name-hint" className={input} />
      <button className={button} disabled={pending || !hydrated}>
        {pending ? "Joining…" : "Join the campaign"}
      </button>
      {state.error && (
        <p role="alert" className="text-sm text-dm-only">
          {state.error}
        </p>
      )}
    </form>
  );
}
