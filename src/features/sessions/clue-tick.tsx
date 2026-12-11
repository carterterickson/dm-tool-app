"use client";

import { setEntityStatus } from "./actions";

/** A tick box that marks a clue found (or not found yet) and saves at once (card #580). */
export function ClueTick({ id, found, name }: { id: string; found: boolean; name: string }) {
  return (
    <form action={setEntityStatus} className="flex">
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="status" value={found ? "unfound" : "found"} />
      <input
        type="checkbox"
        defaultChecked={found}
        aria-label={`Found: ${name}`}
        onChange={(e) => e.currentTarget.form?.requestSubmit()}
        className="size-5 shrink-0 cursor-pointer accent-[var(--good)]"
      />
    </form>
  );
}
