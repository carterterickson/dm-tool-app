"use client";

import { useState } from "react";
import { useFormStatus } from "react-dom";
import { button, buttonQuiet, input } from "@/components/ui/styles";
import { deleteWorld } from "@/features/worlds/actions";

/** Posts to the sample route; shows progress because loading takes a few seconds. */
export function SampleWorldButton({ label, quiet }: { label: string; quiet?: boolean }) {
  const [busy, setBusy] = useState(false);
  return (
    <form method="post" action="/api/sample-world" onSubmit={() => setBusy(true)}>
      <button className={quiet ? buttonQuiet : button} disabled={busy} aria-busy={busy}>
        {busy ? "Building the sample world…" : label}
      </button>
    </form>
  );
}

/** "Delete world" behind a fold: type the name, then the red button unlocks. */
export function DeleteWorld({ worldId, name }: { worldId: string; name: string }) {
  const [typed, setTyped] = useState("");
  return (
    <details className="group text-sm">
      <summary className="min-h-9 cursor-pointer text-muted underline-offset-2 hover:underline">Delete world…</summary>
      <form action={deleteWorld} className="mt-3 flex flex-col gap-2 rounded-lg border border-bad/50 p-4">
        <input type="hidden" name="worldId" value={worldId} />
        <p>
          This deletes <strong>{name}</strong> with every campaign, session, map, picture and note in it. It can&apos;t be undone.
          Export it first if you might want it back.
        </p>
        <label className="flex flex-col gap-1">
          <span>Type the world&apos;s name to confirm</span>
          <input name="confirm" value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" className={input} placeholder={name} />
        </label>
        <DeleteButton ready={typed.trim() === name} />
      </form>
    </details>
  );
}

function DeleteButton({ ready }: { ready: boolean }) {
  const { pending } = useFormStatus();
  return (
    <button
      disabled={!ready || pending}
      className="inline-flex min-h-11 items-center justify-center self-start rounded-md border-2 border-bad bg-surface px-4 text-sm font-semibold text-bad transition hover:bg-surface-2 disabled:opacity-40 sm:min-h-9"
    >
      {pending ? "Deleting…" : "Delete this world forever"}
    </button>
  );
}
