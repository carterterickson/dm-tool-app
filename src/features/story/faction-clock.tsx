"use client";

import { useState } from "react";
import { button, buttonQuiet, input, label, select } from "@/components/ui/styles";
import { setFactionClock } from "./actions";

/**
 * Set a faction's goal clock right on its tracker card: pick a clock, start a new one, or clear it.
 * Carter's review #200: the tracker showed "Goal clock: none" with no way to change it.
 */
export function FactionClockPicker({ factionId, factionName, campaignId, current, clocks }: { factionId: string; factionName: string; campaignId: string; current?: string; clocks: { id: string; name: string }[] }) {
  const [open, setOpen] = useState(false);
  const [choice, setChoice] = useState(current ?? (clocks.length ? "" : "new"));
  const id = `fc-${factionId}`;
  if (!open)
    return (
      <button type="button" className={`${buttonQuiet} self-start`} onClick={() => setOpen(true)} aria-label={`${current ? "Change" : "Add a"} goal clock for ${factionName}`}>
        {current ? "Change goal clock" : "+ Add a goal clock"}
      </button>
    );
  return (
    <form
      action={async (fd) => {
        await setFactionClock(fd);
        setOpen(false);
      }}
      className="flex flex-col gap-2 rounded-md border border-border bg-surface-2 p-2" aria-label={`Goal clock for ${factionName}`}>
      <input type="hidden" name="id" value={factionId} />
      <input type="hidden" name="campaignId" value={campaignId} />
      <label className={label} htmlFor={`${id}-pick`}>
        Goal clock
      </label>
      <select id={`${id}-pick`} name="clock" className={select} value={choice} onChange={(e) => setChoice(e.target.value)}>
        <option value="">None</option>
        {clocks.map((c) => (
          <option key={c.id} value={c.id}>
            {c.name}
          </option>
        ))}
        <option value="new">Start a new clock…</option>
      </select>
      {choice === "new" && (
        <div className="flex flex-wrap gap-2">
          <label className="sr-only" htmlFor={`${id}-name`}>
            New clock name
          </label>
          <input id={`${id}-name`} name="name" required maxLength={200} placeholder="What they are working toward" className={`${input} min-w-0 flex-1`} />
          <label className="sr-only" htmlFor={`${id}-seg`}>
            Segments
          </label>
          <select id={`${id}-seg`} name="segments" defaultValue="6" className={`${select} w-20`}>
            {["4", "6", "8", "10", "12"].map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </div>
      )}
      <div className="flex gap-2">
        <button className={button}>Save</button>
        <button type="button" className={buttonQuiet} onClick={() => setOpen(false)}>
          Cancel
        </button>
      </div>
    </form>
  );
}
