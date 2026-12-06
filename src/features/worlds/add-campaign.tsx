"use client";

import { useFormStatus } from "react-dom";
import { createCampaignGuided } from "./actions";

/**
 * The world page's "Add campaign" tile. Creating the campaign and opening setup takes a moment
 * on the live app, so the tile answers the click at once: a spinner and "Creating…" (note on #249).
 */
export function AddCampaignTile({ worldId }: { worldId: string }) {
  return (
    <form action={createCampaignGuided} className="h-full">
      <input type="hidden" name="worldId" value={worldId} />
      <TileButton />
    </form>
  );
}

function TileButton() {
  const { pending } = useFormStatus();
  return (
    <button
      disabled={pending}
      aria-busy={pending}
      className="flex h-full min-h-24 w-full cursor-pointer items-center justify-center gap-2 rounded-lg border-2 border-dashed border-border p-4 font-semibold text-muted transition-colors hover:border-accent hover:bg-surface-2 hover:text-accent disabled:cursor-progress disabled:border-accent disabled:text-accent"
    >
      {pending ? (
        <>
          <span aria-hidden className="size-4 animate-spin rounded-full border-2 border-current border-t-transparent" />
          Creating your campaign…
        </>
      ) : (
        <>
          <span aria-hidden className="text-xl leading-none">+</span> Add campaign
        </>
      )}
    </button>
  );
}
