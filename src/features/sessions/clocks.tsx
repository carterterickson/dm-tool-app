"use client";

import { useEffect, useState } from "react";
import { CLOCK_START, CLOCK_STEPS, formatClock } from "./prep";

type SaveMeta = (sessionId: string, meta: { clock?: number; prepSeconds?: number }) => Promise<unknown>;

/**
 * In-world clock with advance buttons (T-05.01.05). Advances save right away; a failed save
 * shows a warning and keeps the local value so the DM can carry on.
 */
export function InWorldClock({
  sessionId,
  initial,
  label,
  onSave,
}: {
  sessionId: string;
  initial?: number;
  /** The session's in-world date text, shown beside the day count. */
  label?: string;
  onSave: SaveMeta;
}) {
  const [minutes, setMinutes] = useState(initial ?? CLOCK_START);
  const [error, setError] = useState(false);
  const c = formatClock(minutes);
  const advance = (by: number) => {
    const next = Math.max(0, minutes + by);
    setMinutes(next);
    onSave(sessionId, { clock: next }).then(
      () => setError(false),
      () => setError(true),
    );
  };
  return (
    <div className="flex flex-col gap-2 text-xs" role="group" aria-label="In-world clock">
      {/* Readout on its own line, then one even row of steps, so a narrow sidebar never leaves ragged rows. */}
      <p className="flex flex-wrap items-baseline gap-x-1.5">
        <span className="font-mono tabular-nums" aria-live="polite">
          <span className="text-muted">Day {c.day}</span> {c.time} <span className="text-muted">{c.part}</span>
        </span>
        {label && <span className="text-muted">· {label}</span>}
      </p>
      <div className="grid grid-cols-[repeat(auto-fit,minmax(4.25rem,1fr))] gap-1">
        <button type="button" onClick={() => advance(-10)} className="min-h-9 rounded border border-border bg-surface px-1.5 whitespace-nowrap text-muted hover:bg-surface-2" aria-label="Back 10 minutes">
          −10 min
        </button>
        {CLOCK_STEPS.map((s) => (
          <button key={s.label} type="button" onClick={() => advance(s.minutes)} className="min-h-9 rounded border border-border bg-surface px-1.5 whitespace-nowrap hover:bg-surface-2">
            {s.label}
          </button>
        ))}
      </div>
      {error && <span className="text-bad">Clock not saved</span>}
    </div>
  );
}

/**
 * Prep timer (T-04.03.04). Start and pause; the total saves every minute while running and on
 * pause, so a closed tab loses at most a minute.
 */
export function PrepTimer({
  sessionId,
  initial = 0,
  goalMinutes = 60,
  onSave,
  onMinutes,
}: {
  sessionId: string;
  initial?: number;
  goalMinutes?: number;
  onSave: SaveMeta;
  /** Whole minutes spent, once the timer has been used: for the prep steps' pace line. */
  onMinutes?: (minutes: number) => void;
}) {
  const [banked, setBanked] = useState(initial);
  const [since, setSince] = useState<number | null>(null);
  const [now, setNow] = useState(0);
  const [used, setUsed] = useState(initial > 0);

  useEffect(() => {
    if (since === null) return;
    const tick = () => setNow(Date.now());
    tick();
    // Carter (#110): count by the minute, so a 15-second tick is plenty.
    const t = setInterval(tick, 15_000);
    return () => clearInterval(t);
  }, [since]);

  // Save the running total every minute.
  useEffect(() => {
    if (since === null) return;
    const t = setInterval(() => {
      onSave(sessionId, { prepSeconds: banked + Math.floor((Date.now() - since) / 1000) }).catch(() => {});
    }, 60_000);
    return () => clearInterval(t);
  }, [since, banked, sessionId, onSave]);

  const running = since !== null;
  const total = banked + (running && now ? Math.max(0, Math.floor((now - since) / 1000)) : 0);
  const over = total > goalMinutes * 60;
  const minutes = Math.floor(total / 60);
  useEffect(() => {
    if (used) onMinutes?.(minutes);
  }, [used, minutes, onMinutes]);
  const toggle = () => {
    if (running) {
      const next = banked + Math.floor((Date.now() - since) / 1000);
      setBanked(next);
      setSince(null);
      onSave(sessionId, { prepSeconds: next }).catch(() => {});
    } else {
      setNow(Date.now());
      setSince(Date.now());
      setUsed(true);
    }
  };
  return (
    <div className="flex items-center gap-2 text-sm" role="group" aria-label="Prep timer">
      <button
        type="button"
        onClick={toggle}
        aria-pressed={running}
        className={`min-h-9 rounded-md border px-3 text-sm ${running ? "border-accent bg-accent-soft font-medium" : "border-border bg-surface hover:bg-surface-2"}`}
      >
        {running ? "Pause prep" : used ? "Resume prep" : "Start prep timer"}
      </button>
      <span className={`font-mono tabular-nums ${over ? "text-warn" : "text-muted"}`} title={`Goal: ${goalMinutes} minutes`}>
        {minutes} min
        <span className="text-xs"> of {goalMinutes}</span>
      </span>
    </div>
  );
}
