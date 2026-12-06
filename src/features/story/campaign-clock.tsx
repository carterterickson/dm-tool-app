"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { buttonQuiet, input } from "@/components/ui/styles";
import { advanceCampaignTime } from "./actions";
import { stepLabel, type DateView } from "./campaign-date";
import type { Step } from "@/features/worldbuilding/calendar";

const QUICK: [number, string, string][] = [
  [8, "hours", "+8 hours"],
  [1, "days", "+1 day"],
  [1, "weeks", "+1 week"],
];

/** Campaign date with weekday, season and moons, plus "advance time" (T-02.07.04). */
export function CampaignClock({
  worldId,
  campaignId,
  date,
  hasCalendar,
  preview = false,
}: {
  worldId: string;
  campaignId: string;
  date: DateView;
  hasCalendar: boolean;
  preview?: boolean;
}) {
  const [pending, start] = useTransition();
  const [amount, setAmount] = useState(3);
  const [unit, setUnit] = useState("days");
  const [msg, setMsg] = useState("");
  const go = (n: number, u: string) => {
    if (preview) return setMsg(`Preview: would pass ${stepLabel({ amount: n, unit: u as Step["unit"] })}.`);
    const f = new FormData();
    Object.entries({ worldId, campaignId, amount: String(n), unit: u }).forEach(([k, v]) => f.set(k, v));
    start(async () => {
      try {
        setMsg(`Now ${await advanceCampaignTime(f)}.`);
      } catch (e) {
        setMsg(e instanceof Error ? e.message : "Couldn't move the date");
      }
    });
  };
  const extra = [date.weekday, date.season, ...date.holidays].filter(Boolean).join(" · ");
  return (
    <section aria-label="Campaign date" className="flex flex-col gap-2 rounded-lg border border-border bg-surface p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <div className="flex min-w-0 flex-col">
          <span className="text-xs font-semibold text-muted uppercase">In-world date</span>
          <span className="text-base font-semibold">{date.text || "Not set"}</span>
          {extra && <span className="text-xs text-muted">{extra}</span>}
        </div>
        {date.moons.length > 0 && <span className="text-sm text-muted">{date.moons.join("  ")}</span>}
      </div>
      {hasCalendar ? (
        <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Advance time">
          {QUICK.map(([n, u, label]) => (
            <button key={label} type="button" disabled={pending} onClick={() => go(n, u)} className={`${buttonQuiet} min-h-9 px-3`}>
              {label}
            </button>
          ))}
          <span className="flex items-center gap-1">
            <label className="sr-only" htmlFor="time-amount">
              Amount
            </label>
            <input id="time-amount" type="number" min={1} value={amount} onChange={(e) => setAmount(Number(e.target.value))} className={`${input} min-h-9 w-16`} />
            <label className="sr-only" htmlFor="time-unit">
              Unit
            </label>
            <select id="time-unit" value={unit} onChange={(e) => setUnit(e.target.value)} className={`${input} min-h-9 w-auto`}>
              {["hours", "days", "weeks", "months", "years"].map((u) => (
                <option key={u}>{u}</option>
              ))}
            </select>
            <button type="button" disabled={pending || amount < 1} onClick={() => go(amount, unit)} className={`${buttonQuiet} min-h-9 px-3`}>
              Pass
            </button>
          </span>
        </div>
      ) : (
        <p className="text-sm text-muted">
          <Link href={`/w/${worldId}/build/calendar`} className="text-accent hover:underline">
            Set up a calendar
          </Link>{" "}
          to move time from here.
        </p>
      )}
      {msg && (
        <p role="status" className="text-sm text-muted">
          {msg}
        </p>
      )}
    </section>
  );
}
