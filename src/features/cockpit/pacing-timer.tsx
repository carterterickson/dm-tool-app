"use client";

import { useEffect, useRef, useState } from "react";
import type { PrepMeta } from "@/features/sessions/prep";
import { epochMinutes, fromClock, hoursMinutes, pacing, playedMinutes, toClock } from "./pacing";

const BREAKS = [0, 60, 75, 90, 120];

/**
 * Time played (pausable, Carter #140), countdown to the planned end with a cliffhanger nudge,
 * and break reminders (F-05.10). The countdown follows the wall clock, so pausing doesn't move the end.
 */
export function PacingTimer({
  sessionId,
  startedAt,
  plannedEnd: initialEnd,
  breakEvery: initialBreak,
  pausedAt: initialPausedAt,
  pausedMinutes: initialPausedMinutes,
  onSave,
  compact = false,
}: {
  /** The collapsed sidebar: time played and an icon-only pause button (note #248). */
  compact?: boolean;
  sessionId: string;
  startedAt: string | null;
  plannedEnd?: number;
  breakEvery?: number;
  pausedAt?: number;
  pausedMinutes?: number;
  onSave: (id: string, meta: PrepMeta) => Promise<unknown>;
}) {
  const [pausedAt, setPausedAt] = useState(initialPausedAt);
  const [pausedMinutes, setPausedMinutes] = useState(initialPausedMinutes ?? 0);
  const [now, setNow] = useState<Date | null>(null);
  const [end, setEnd] = useState(initialEnd);
  const [every, setEvery] = useState(initialBreak ?? 90);
  const [lastBreak, setLastBreak] = useState<Date | null>(null);
  const [hidden, setHidden] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [pauseFailed, setPauseFailed] = useState(false);
  const box = useRef<HTMLDetailsElement>(null);
  const key = `dm-break-${sessionId}`;

  useEffect(() => {
    const tick = () => setNow(new Date());
    const first = setTimeout(() => {
      try {
        const v = sessionStorage.getItem(key);
        if (v) setLastBreak(new Date(v));
      } catch {}
      tick();
    }, 0);
    const t = setInterval(tick, 30_000);
    return () => {
      clearTimeout(first);
      clearInterval(t);
    };
  }, [key]);

  if (!now) return null;
  const start = startedAt ? new Date(startedAt) : null;
  const paused = pausedAt !== undefined;
  // No break reminders while paused: the table is already on a break.
  const p = pacing({ now, startedAt: start, plannedEnd: end, breakEvery: paused ? 0 : every, lastBreak });
  const played = playedMinutes({ now, startedAt: start, pausedAt, pausedMinutes });
  const save = (meta: PrepMeta) => {
    setFailed(false);
    onSave(sessionId, meta).catch(() => setFailed(true));
  };
  const tookBreak = () => {
    const at = new Date();
    setLastBreak(at);
    try {
      sessionStorage.setItem(key, at.toISOString());
    } catch {}
    // Close the settings so the confirmation under the timer is what Carter sees (#110).
    if (box.current) box.current.open = false;
  };
  // Pause saves undo themselves on failure and say so beside the button, not in the closed settings.
  const savePause = (meta: PrepMeta, undo: () => void) => {
    setPauseFailed(false);
    onSave(sessionId, meta).catch(() => {
      undo();
      setPauseFailed(true);
    });
  };
  const togglePause = () => {
    const at = new Date();
    const before = { pausedAt, pausedMinutes };
    const undo = () => {
      setPausedAt(before.pausedAt);
      setPausedMinutes(before.pausedMinutes);
    };
    if (paused) {
      const total = pausedMinutes + Math.max(0, epochMinutes(at) - pausedAt!);
      setPausedMinutes(total);
      setPausedAt(undefined);
      // A pause is a break, so the break reminder starts over.
      setLastBreak(at);
      try {
        sessionStorage.setItem(key, at.toISOString());
      } catch {}
      savePause({ pausedAt: null, pausedMinutes: total }, undo);
    } else {
      setPausedAt(epochMinutes(at));
      savePause({ pausedAt: epochMinutes(at) }, undo);
    }
  };
  const time = (d: Date) => d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  const breakLine = lastBreak
    ? `Break logged at ${time(lastBreak)}${every ? ` · next reminder about ${time(new Date(lastBreak.getTime() + every * 60000))}` : ""}`
    : null;
  const nudgeKey = p.nudge ? `${p.nudge.kind}-${p.nudge.kind === "break" ? (lastBreak?.getTime() ?? 0) : end}` : null;

  if (compact)
    return (
      <div className="flex flex-col items-center gap-1" role="group" aria-label="Time played">
        <span className={`font-mono text-xs font-semibold tabular-nums ${paused ? "text-muted" : ""}`} title="Time played, without pauses">
          {played !== null ? hoursMinutes(played) : "–"}
        </span>
        {played !== null && (
          <button
            type="button"
            onClick={togglePause}
            aria-pressed={paused}
            aria-label={paused ? "Resume" : "Pause"}
            title={paused ? "Resume the session timer" : "Pause the session timer"}
            className={`grid size-9 place-items-center rounded-md border ${paused ? "border-accent bg-accent-soft text-accent" : "border-border bg-surface hover:bg-surface-2"}`}
          >
            <svg aria-hidden viewBox="0 0 16 16" className="size-4" fill="currentColor">
              {paused ? <path d="M5 3.5v9l7.5-4.5z" /> : <path d="M4.5 3h2.5v10H4.5zM9 3h2.5v10H9z" />}
            </svg>
          </button>
        )}
      </div>
    );

  return (
    <>
      {played !== null && (
        <div className="flex basis-full flex-wrap items-center gap-2" role="group" aria-label="Time played">
          <span className={`font-mono text-lg font-semibold tabular-nums ${paused ? "text-muted" : ""}`} title="Real time since the session started, without pauses">
            {hoursMinutes(played)} played
          </span>
          <button
            type="button"
            onClick={togglePause}
            aria-pressed={paused}
            className={`min-h-9 rounded-md border px-3 text-sm ${paused ? "border-accent bg-accent-soft font-semibold" : "border-border bg-surface hover:bg-surface-2"}`}
          >
            {paused ? "Resume" : "Pause"}
          </button>
          {paused && (
            <span role="status" className="text-xs text-muted">
              Paused at {time(new Date(pausedAt! * 60000))}
            </span>
          )}
          {pauseFailed && (
            <span role="status" className="text-xs text-bad">
              Couldn’t save the pause. Check your connection and try again.
            </span>
          )}
        </div>
      )}
      <details ref={box} className="text-xs open:basis-full">
        <summary
          className={`inline-flex min-h-10 cursor-pointer list-none items-center rounded-md border border-border bg-surface px-3 font-mono tabular-nums hover:bg-surface-2 ${p.label ? "text-lg font-semibold" : "text-sm"} ${p.left !== null && p.left <= 30 ? "text-warn" : p.label ? "text-text" : "text-muted"}`}
          aria-label="Session timer"
        >
          {p.label ? `${p.label} · ends ${toClock(end!)}` : "Set end time"}
        </summary>
        <div className="mt-2 flex flex-col gap-2 rounded-md border border-border bg-surface p-3">
          <label className="flex flex-col gap-1 text-xs font-medium">
            Planned end
            <input
              type="time"
              defaultValue={end === undefined ? "" : toClock(end)}
              onChange={(e) => {
                if (!e.target.value) {
                  setEnd(undefined);
                  save({ plannedEnd: null });
                  return;
                }
                const m = fromClock(e.target.value);
                if (m === null) return;
                setEnd(m);
                save({ plannedEnd: m });
              }}
              className="min-h-9 rounded border border-border bg-surface px-2 text-sm"
            />
          </label>
          <label className="flex flex-col gap-1 text-xs font-medium">
            Break reminder
            <select
              value={every}
              onChange={(e) => {
                setEvery(Number(e.target.value));
                save({ breakEvery: Number(e.target.value) });
              }}
              className="min-h-9 rounded border border-border bg-surface px-2 text-sm"
            >
              {BREAKS.map((b) => (
                <option key={b} value={b}>
                  {b ? `Every ${b} minutes` : "Off"}
                </option>
              ))}
            </select>
          </label>
          <button type="button" onClick={tookBreak} className="min-h-9 rounded border border-border text-sm hover:bg-surface-2">
            We just took a break
          </button>
          {failed && (
            <p role="status" className="text-xs text-bad">
              Couldn’t save. Check your connection and try again.
            </p>
          )}
        </div>
      </details>
      {breakLine && (
        <p role="status" className="basis-full text-xs text-muted">
          {breakLine}
        </p>
      )}
      {p.nudge && hidden !== nudgeKey && (
        <div role="alert" className={`flex w-full flex-wrap items-center gap-2 rounded-md border px-2 py-1 text-sm ${p.nudge.kind === "break" ? "border-accent" : "border-warn"}`}>
          <span className="flex-1">{p.nudge.text}</span>
          {p.nudge.kind === "break" && (
            <button type="button" onClick={tookBreak} className="min-h-8 rounded border border-border px-2 text-xs hover:bg-surface-2">
              Took a break
            </button>
          )}
          <button type="button" onClick={() => setHidden(nudgeKey)} className="min-h-8 rounded px-2 text-xs text-muted hover:bg-surface-2">
            Dismiss
          </button>
        </div>
      )}
    </>
  );
}
