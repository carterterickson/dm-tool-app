"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { clock, recState, startRecording, stopRecording, subscribe } from "./recorder";

/**
 * Record button in Run's header. Audio stays on this laptop; the After page turns it into text.
 * Keeps recording while you move around the app (one recorder per tab).
 */
export function RecordControl({ sessionId }: { sessionId: string }) {
  const rec = useSyncExternalStore(subscribe, recState, recState);
  const live = rec.on && rec.sessionId === sessionId;
  const [now, setNow] = useState(0);
  useEffect(() => {
    if (!live) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [live]);
  const busyElsewhere = rec.on && rec.sessionId !== sessionId;

  return (
    <span className="flex items-center gap-1">
      <button
        type="button"
        disabled={busyElsewhere || rec.saving}
        aria-pressed={live}
        aria-label={live ? `Stop recording (${clock((now || rec.startedAt) - rec.startedAt)} so far)` : rec.saving ? "Saving the recording" : "Record"}
        onClick={() => void (live ? stopRecording() : startRecording(sessionId))}
        title={live ? "Stop recording" : "Record the table on this laptop (stays on this laptop; the After page turns it into text)"}
        className={`inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-md border px-2.5 text-sm font-semibold sm:min-h-9 disabled:opacity-50 ${live ? "border-bad text-bad hover:bg-bad/10" : "border-border bg-surface hover:bg-surface-2"}`}
      >
        <span aria-hidden className={`size-2.5 bg-bad ${live ? "animate-pulse rounded-[2px]" : "rounded-full"}`} />
        <span aria-hidden className={live ? "tabular-nums" : "hidden sm:inline"}>
          {live ? clock((now || rec.startedAt) - rec.startedAt) : rec.saving ? "Saving…" : "Record"}
        </span>
      </button>
      {rec.error && (
        <span role="alert" className="max-w-56 text-xs text-bad">
          {rec.error}
        </span>
      )}
    </span>
  );
}
