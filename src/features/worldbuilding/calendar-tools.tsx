"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { button, buttonQuiet, input } from "@/components/ui/styles";
import { advanceToday, createCalendar } from "./actions";
import { PRESETS } from "./calendar";

/** "Advance time" buttons (T-02.07.04). */
export function AdvanceTime({ worldId, calendarId, preview = false }: { worldId: string; calendarId: string; preview?: boolean }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [amount, setAmount] = useState(3);
  const [unit, setUnit] = useState("days");
  const [msg, setMsg] = useState("");
  const go = (n: number, u: string) => {
    if (preview) {
      setMsg(`Preview: would move ${n} ${u}.`);
      return;
    }
    start(async () => {
      try {
        const next = await advanceToday({ worldId, calendarId, amount: n, unit: u });
        setMsg(`Now ${next}.`);
        router.refresh();
      } catch (e) {
        setMsg(e instanceof Error ? e.message : "Couldn't move the date");
      }
    });
  };
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Advance time">
        {[
          [1, "days", "+1 day"],
          [1, "weeks", "+1 week"],
          [1, "months", "+1 month"],
        ].map(([n, u, label]) => (
          <button key={label} type="button" disabled={pending} onClick={() => go(n as number, u as string)} className={`${buttonQuiet} min-h-9 px-3`}>
            {label}
          </button>
        ))}
        <span className="flex items-center gap-1">
          <label className="sr-only" htmlFor="adv-amount">
            Amount
          </label>
          <input id="adv-amount" type="number" value={amount} onChange={(e) => setAmount(Number(e.target.value))} className={`${input} min-h-9 w-20`} />
          <label className="sr-only" htmlFor="adv-unit">
            Unit
          </label>
          <select id="adv-unit" value={unit} onChange={(e) => setUnit(e.target.value)} className={`${input} min-h-9 w-auto`}>
            {["days", "weeks", "months", "years"].map((u) => (
              <option key={u}>{u}</option>
            ))}
          </select>
          <button type="button" disabled={pending || !amount} onClick={() => go(amount, unit)} className={`${button} min-h-9 px-3`}>
            Move
          </button>
        </span>
      </div>
      {msg && (
        <p role="status" className="text-sm text-muted">
          {msg}
        </p>
      )}
    </div>
  );
}

/** First-run picker: start from a preset, then edit it like any entry. */
export function CalendarSetup({ worldId, preview = false }: { worldId: string; preview?: boolean }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [year, setYear] = useState(1203);
  const [err, setErr] = useState("");
  return (
    <div className="flex flex-col gap-3 rounded-lg border border-border bg-surface p-4">
      <p>No calendar yet. Start from a preset and edit months, moons and holidays after.</p>
      <label className="flex w-40 flex-col gap-1 text-sm font-medium">
        Starting year
        <input type="number" className={input} value={year} onChange={(e) => setYear(Number(e.target.value))} />
      </label>
      <div className="grid gap-2 sm:grid-cols-3">
        {Object.entries(PRESETS).map(([key, p]) => (
          <button
            key={key}
            type="button"
            disabled={pending || preview}
            className={`${buttonQuiet} h-auto py-3`}
            onClick={() =>
              start(async () => {
                try {
                  await createCalendar({ worldId, preset: key, year });
                  router.refresh();
                } catch (e) {
                  setErr(e instanceof Error ? e.message : "Couldn't create it");
                }
              })
            }
          >
            {p.label}
          </button>
        ))}
      </div>
      {err && <p role="alert" className="text-sm text-bad">{err}</p>}
    </div>
  );
}
