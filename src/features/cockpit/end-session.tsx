"use client";

import { discardSessionRun, setSessionStatus, startSession } from "@/features/sessions/actions";
import { RecordControl } from "@/features/after/record-control";
import { stopRecording } from "@/features/after/recorder";
import type { Attendance } from "@/features/sessions/prep";

const pop = "absolute top-full right-0 z-30 mt-1 flex w-72 flex-col gap-2 rounded-lg border border-border bg-surface p-3 text-sm shadow-lg";

/**
 * Start / End session beside Off-script! (Carter, Dec 2 review #107).
 * Before play: Start session asks who's playing, then goes live.
 * Live: a red End session asks once, with "End and cool down" or "Discard" for a session started by accident.
 */
export function SessionControl({
  sessionId,
  status,
  pcs,
  attendance = {},
  preview,
}: {
  sessionId: string;
  status: string;
  pcs: { id: string; name: string }[];
  attendance?: Attendance;
  preview?: boolean;
}) {
  const stop = preview ? (e: React.FormEvent) => e.preventDefault() : undefined;
  if (status === "played") return null;
  if (status !== "live")
    return (
      <details>
        <summary className="inline-flex min-h-9 cursor-pointer list-none items-center rounded-md bg-accent px-3 text-sm font-semibold text-accent-text hover:opacity-90">
          Start session
        </summary>
        <form action={startSession} onSubmit={stop} className={pop}>
          <input type="hidden" name="id" value={sessionId} />
          {pcs.length > 0 ? (
            <fieldset className="flex flex-col gap-1">
              <legend className="mb-1 font-semibold">Who&apos;s playing?</legend>
              {pcs.map((pc) => (
                <label key={pc.id} className="flex min-h-8 items-center gap-2">
                  <input type="hidden" name="all" value={pc.id} />
                  <input type="checkbox" name="pc" value={pc.id} defaultChecked={attendance[pc.id] !== "absent"} className="size-4 accent-[var(--accent)]" />
                  {pc.name}
                </label>
              ))}
            </fieldset>
          ) : (
            <p className="text-muted">No PCs in this campaign yet. You can add them later.</p>
          )}
          <button className="min-h-9 rounded-md bg-accent px-3 font-semibold text-accent-text hover:opacity-90">Start session</button>
        </form>
      </details>
    );
  return (
    <>
    <RecordControl sessionId={sessionId} />
    <details>
      <summary className="inline-flex min-h-9 cursor-pointer list-none items-center rounded-md border border-bad bg-bad px-3 text-sm font-semibold text-bg hover:opacity-90">
        End session
      </summary>
      <div className={pop}>
        {/* Ending also stops the laptop recording, so its last part is saved for the After page. */}
        <form action={setSessionStatus} onSubmit={(e) => (stop?.(e), void stopRecording())} className="flex flex-col gap-2">
          <p>End the session and start the cooldown? The log and notes stay as they are.</p>
          <input type="hidden" name="id" value={sessionId} />
          <input type="hidden" name="status" value="played" />
          <button className="min-h-9 rounded-md bg-accent px-3 font-semibold text-accent-text hover:opacity-90">End and cool down</button>
        </form>
        <form action={discardSessionRun} onSubmit={stop} className="mt-1 flex flex-col gap-2 border-t border-border pt-3">
          <p className="text-muted">Started by accident? Discard puts it back to planned and deletes tonight&apos;s log and fight. Prep stays.</p>
          <input type="hidden" name="id" value={sessionId} />
          <button className="min-h-9 rounded-md border border-bad px-3 font-medium text-bad hover:bg-bad/10">Discard this run</button>
        </form>
      </div>
    </details>
    </>
  );
}
