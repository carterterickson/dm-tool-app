"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import {
  clock,
  recState,
  startRecording,
  stopRecording,
  subscribe,
} from "./recorder";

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
  // A mic error shows once for a few seconds, then lives on the button (usage test pick, Dec 10):
  // a blocked mic used to keep a red line in the Run header all session.
  const [faded, setFaded] = useState("");
  useEffect(() => {
    if (!rec.error) return;
    const t = setTimeout(() => setFaded(rec.error ?? ""), 8000);
    return () => clearTimeout(t);
  }, [rec.error]);
  const shownError = rec.error && rec.error !== faded ? rec.error : "";
  const quietError = !!rec.error && rec.error === faded;

  return (
    <span className="flex items-center gap-1">
      <button
        type="button"
        disabled={busyElsewhere || rec.saving}
        aria-pressed={live}
        aria-label={
          live
            ? `Stop recording (${clock((now || rec.startedAt) - rec.startedAt)} so far)`
            : rec.saving
              ? "Saving the recording"
              : quietError
                ? "Record (the microphone was blocked)"
                : "Record"
        }
        onClick={() =>
          void (live ? stopRecording() : startRecording(sessionId))
        }
        title={
          live
            ? "Stop recording"
            : rec.error
              ? `Not recording: ${rec.error}`
              : "Record the table on this laptop (stays on this laptop; the After page turns it into text)"
        }
        className={`inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-md border px-2.5 text-sm font-semibold sm:min-h-9 disabled:opacity-50 ${live ? "border-bad text-bad hover:bg-bad/10" : "border-border bg-surface hover:bg-surface-2"}`}
      >
        <span
          aria-hidden
          className={`size-2.5 ${quietError ? "border-2 border-bad" : "bg-bad"} ${live ? "animate-pulse rounded-[2px]" : "rounded-full"}`}
        />
        <span
          aria-hidden
          className={live ? "tabular-nums" : "hidden sm:inline"}
        >
          {live
            ? clock((now || rec.startedAt) - rec.startedAt)
            : rec.saving
              ? "Saving…"
              : "Record"}
        </span>
      </button>
      {shownError && (
        <span role="alert" className="max-w-56 text-xs text-bad">
          {shownError}
        </span>
      )}
    </span>
  );
}
