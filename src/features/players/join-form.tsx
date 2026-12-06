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
        Your name at the table
      </label>
      <input id="name" name="name" defaultValue={defaultName} maxLength={60} autoComplete="given-name" className={input} />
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
