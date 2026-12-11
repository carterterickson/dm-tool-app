"use client";

import { useState, useTransition } from "react";
import { setMyPageHidden } from "./actions";

/**
 * Who sees this player's character page (usage test pick, Dec 10). Visible to the party by
 * default; the player can keep it to themselves and the DM. The DM always sees it.
 */
export function PagePrivacy({ campaignId, entityId, privacy }: { campaignId: string; entityId: string; privacy: "party" | "hidden" | "dm" }) {
  const [now, setNow] = useState(privacy);
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  if (now === "dm") return <p className="text-sm text-muted">Your DM keeps your character page private for now. Only you and the DM see it.</p>;
  const pick = (hidden: boolean) =>
    start(async () => {
      setError("");
      const r = await setMyPageHidden(campaignId, entityId, hidden);
      if (r.ok && r.privacy) setNow(r.privacy);
      else setError(r.error ?? "Couldn't change who sees your page.");
    });
  const opt = (on: boolean) => `min-h-11 rounded-md px-3 text-sm font-medium sm:min-h-9 ${on ? "bg-accent text-accent-text" : "hover:bg-surface-2"}`;
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
      <span id={`privacy-${entityId}`} className="text-muted">
        Who sees your character page
      </span>
      <div role="group" aria-labelledby={`privacy-${entityId}`} className="flex gap-1 rounded-lg border border-border bg-surface p-1">
        <button type="button" aria-pressed={now === "party"} disabled={pending} onClick={() => pick(false)} className={opt(now === "party")}>
          The party
        </button>
        <button type="button" aria-pressed={now === "hidden"} disabled={pending} onClick={() => pick(true)} className={opt(now === "hidden")}>
          Only me and the DM
        </button>
      </div>
      {error && (
        <span role="alert" className="text-bad">
          {error}
        </span>
      )}
    </div>
  );
}
