"use client";

import { useState, useTransition } from "react";
import { buttonQuiet, select } from "@/components/ui/styles";
import { setCurrentPlace } from "./actions";
import type { CampaignPlace } from "./types";

type Setter = (input: { campaignId: string; placeId: string | null }) => Promise<unknown>;

const small = buttonQuiet.replace("px-4", "px-3");

function useSetter(set: Setter, initial: Record<string, string | null>) {
  const [at, setAt] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const move = (campaignId: string, placeId: string | null) => {
    const before = at[campaignId] ?? null;
    setAt((all) => ({ ...all, [campaignId]: placeId }));
    setError(null);
    start(async () => {
      try {
        await set({ campaignId, placeId });
      } catch (e) {
        setAt((all) => ({ ...all, [campaignId]: before }));
        setError(e instanceof Error ? e.message : "Could not move the party");
      }
    });
  };
  return { at, move, error, pending };
}

/** On a location or site page: mark that the party is here, per campaign (T-08.01.07). */
export function PartyHere({ placeId, campaigns, set = setCurrentPlace }: { placeId: string; campaigns: CampaignPlace[]; set?: Setter }) {
  const { at, move, error } = useSetter(set, Object.fromEntries(campaigns.map((c) => [c.id, c.placeId])));
  if (!campaigns.length) return null;
  return (
    <section aria-label="Party location" className="flex flex-col gap-2 rounded-xl border border-border bg-surface p-4 sm:p-5">
      <h2 className="text-sm font-semibold">Party</h2>
      <ul className="flex flex-col gap-2">
        {campaigns.map((c) => {
          const here = at[c.id] === placeId;
          return (
            <li key={c.id} className="flex flex-wrap items-center gap-2 text-sm">
              {campaigns.length > 1 && <span className="font-medium">{c.name}:</span>}
              {here ? (
                <>
                  <span className="rounded-full bg-accent-soft px-2 py-0.5 text-xs font-medium">The party is here</span>
                  <button type="button" className="text-xs text-muted underline" onClick={() => move(c.id, null)}>
                    Clear
                  </button>
                </>
              ) : (
                <button type="button" className={small} onClick={() => move(c.id, placeId)}>
                  Move the party here
                </button>
              )}
            </li>
          );
        })}
      </ul>
      {error && (
        <p role="alert" className="text-sm text-bad">
          {error}
        </p>
      )}
    </section>
  );
}

/** In the cockpit: pick where the party is from the world's locations and sites. */
export function PartyPlaceSelect({
  campaignId,
  current,
  places,
  set = setCurrentPlace,
}: {
  campaignId: string;
  current: string | null;
  places: { id: string; name: string }[];
  set?: Setter;
}) {
  const { at, move, error } = useSetter(set, { [campaignId]: current });
  return (
    <div className="flex flex-col gap-1">
      <label className="flex flex-col gap-1 text-sm">
        <span className="text-xs font-semibold tracking-wide text-muted uppercase">Party is at</span>
        <select className={select} value={at[campaignId] ?? ""} onChange={(e) => move(campaignId, e.target.value || null)}>
          <option value="">Not set</option>
          {places.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      </label>
      {error && (
        <p role="alert" className="text-xs text-bad">
          {error}
        </p>
      )}
    </div>
  );
}
