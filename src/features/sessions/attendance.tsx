"use client";

import { useState, useTransition } from "react";
import { setAttendance } from "./actions";
import { missing, PRESENCE, type Attendance, type Presence } from "./prep";

const LABEL: Record<Presence, string> = { present: "Here", late: "Late", absent: "Away" };
const ON: Record<Presence, string> = {
  present: "border-accent bg-accent-soft text-text",
  late: "border-warn text-warn",
  absent: "border-bad text-bad",
};

/** Who is at the table tonight (T-04.01.02). One tap per player; absent PCs are called out below. */
export function AttendancePicker({
  sessionId,
  pcs,
  initial,
  onSave = setAttendance,
}: {
  sessionId: string;
  pcs: { id: string; name: string; player?: string }[];
  initial: Attendance;
  onSave?: (id: string, a: Attendance) => Promise<unknown>;
}) {
  const [att, setAtt] = useState(initial);
  const [state, setState] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [, start] = useTransition();
  if (!pcs.length) return null;
  const pick = (pc: string, p: Presence) => {
    const next = { ...att, [pc]: p };
    setAtt(next);
    setState("saving");
    start(async () => {
      try {
        await onSave(sessionId, next);
        setState("saved");
      } catch {
        setState("error");
      }
    });
  };
  const { absent, late } = missing(att, pcs);
  const names = (l: { name: string }[]) => l.map((p) => p.name).join(", ");
  return (
    <section aria-labelledby="attendance" className="flex flex-col gap-2 rounded-lg border border-border bg-surface p-4">
      <div className="flex items-center justify-between gap-2">
        <h2 id="attendance" className="eyebrow">
          Attendance
        </h2>
        <span className="text-xs text-muted" aria-live="polite">
          {state === "saving" ? "Saving…" : state === "saved" ? "Saved" : state === "error" ? "Couldn't save. Tap again." : ""}
        </span>
      </div>
      <ul className="flex flex-col gap-1.5">
        {pcs.map((pc) => (
          <li key={pc.id} className="flex items-center gap-2">
            {/* Long names cut off with an ellipsis so every row's buttons line up on the right. */}
            <span className="min-w-0 flex-1 text-sm leading-tight" title={pc.player ? `${pc.name} · ${pc.player}` : pc.name}>
              <span className="block truncate font-medium">{pc.name}</span>
              {pc.player && <span className="block truncate text-xs text-muted">{pc.player}</span>}
            </span>
            <span role="group" aria-label={`${pc.name} attendance`} className="flex shrink-0 gap-1">
              {PRESENCE.map((p) => (
                <button
                  key={p}
                  type="button"
                  aria-pressed={att[pc.id] === p}
                  onClick={() => pick(pc.id, p)}
                  className={`min-h-9 rounded-md border px-2.5 text-sm ${att[pc.id] === p ? ON[p] : "border-border text-muted hover:text-text"}`}
                >
                  {LABEL[p]}
                </button>
              ))}
            </span>
          </li>
        ))}
      </ul>
      {absent.length > 0 && (
        <p role="note" className="text-sm">
          <span className="font-medium text-bad">Away: {names(absent)}.</span> <span className="text-muted">Park their hooks and secrets, or play them as quiet NPCs.</span>
        </p>
      )}
      {late.length > 0 && (
        <p className="text-sm text-muted">
          <span className="font-medium text-warn">Late: {names(late)}.</span> Plan a natural spot for them to arrive.
        </p>
      )}
    </section>
  );
}
