"use client";

import {
  discardSessionRun,
  setAttendance,
  setSessionStatus,
  startSession,
} from "@/features/sessions/actions";
import { RecordControl } from "@/features/after/record-control";
import { startRecording, stopRecording } from "@/features/after/recorder";
import { useRef, useState } from "react";
import {
  missing,
  PRESENCE,
  type Attendance,
  type Presence,
} from "@/features/sessions/prep";
import { useCloseWhenHidden } from "@/lib/close-when-hidden";

const pop =
  "absolute top-full right-0 z-30 mt-1 flex w-72 flex-col gap-2 rounded-lg border border-border bg-surface p-3 text-sm shadow-lg";

/**
 * Start / End session beside Off-script! (Carter, Dec 2 review #107).
 * Before play: Start session opens "Who's at the table?" (everyone Here; Late or Away per PC), then goes live
 * (Carter, Dec 7: attendance belongs in Run, asked when the session starts).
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
  pcs: { id: string; name: string; player?: string }[];
  attendance?: Attendance;
  preview?: boolean;
}) {
  const stop = preview ? (e: React.FormEvent) => e.preventDefault() : undefined;
  if (status === "played") return null;
  if (status !== "live")
    return (
      <>
        <RecordControl sessionId={sessionId} />
        <StartSession
          sessionId={sessionId}
          pcs={pcs}
          attendance={attendance}
          stop={stop}
        />
      </>
    );
  return (
    <>
      <RecordControl sessionId={sessionId} />
      <details className="relative">
        <summary className="inline-flex min-h-9 cursor-pointer list-none items-center rounded-md border border-bad bg-bad px-3 text-sm font-semibold text-bg hover:opacity-90">
          End session
        </summary>
        <div className={pop}>
          {/* Ending also stops the laptop recording, so its last part is saved for the After page. */}
          <form
            action={setSessionStatus}
            onSubmit={(e) => (stop?.(e), void stopRecording())}
            className="flex flex-col gap-2"
          >
            <p>
              End the session and start the cooldown? The log and notes stay as
              they are.
            </p>
            <input type="hidden" name="id" value={sessionId} />
            <input type="hidden" name="status" value="played" />
            <button className="min-h-9 rounded-md bg-accent px-3 font-semibold text-accent-text hover:opacity-90">
              End and cool down
            </button>
          </form>
          <form
            action={discardSessionRun}
            onSubmit={stop}
            className="mt-1 flex flex-col gap-2 border-t border-border pt-3"
          >
            <p className="text-muted">
              Started by accident? Discard puts it back to planned and deletes
              tonight&apos;s log and fight. Prep stays.
            </p>
            <input type="hidden" name="id" value={sessionId} />
            <button className="min-h-9 rounded-md border border-bad px-3 font-medium text-bad hover:bg-bad/10">
              Discard this run
            </button>
          </form>
        </div>
      </details>
    </>
  );
}

const LABEL: Record<Presence, string> = {
  present: "Here",
  late: "Late",
  absent: "Away",
};
const ON: Record<Presence, string> = {
  present: "bg-accent text-accent-text",
  late: "bg-warn text-bg",
  absent: "bg-bad text-bg",
};
const dialogCls =
  "m-auto w-[min(28rem,calc(100vw-2rem))] rounded-xl border border-border bg-surface p-0 text-text shadow-2xl backdrop:bg-black/40";

/** Here / Late / Away for one PC: three buttons in one group. */
function PresencePick({
  name,
  value,
  onPick,
}: {
  name: string;
  value: Presence;
  onPick: (p: Presence) => void;
}) {
  return (
    <span
      role="group"
      aria-label={`${name} attendance`}
      className="inline-flex shrink-0 overflow-hidden rounded-md border border-border"
    >
      {PRESENCE.map((p) => (
        <button
          key={p}
          type="button"
          aria-pressed={value === p}
          onClick={() => onPick(p)}
          className={`min-h-10 border-l border-border px-3 text-sm font-medium first:border-l-0 sm:min-h-9 ${value === p ? ON[p] : "text-muted hover:text-text"}`}
        >
          {LABEL[p]}
        </button>
      ))}
    </span>
  );
}

/** One PC row in the attendance popups: name and player, then Here / Late / Away. */
function PresenceRow({
  pc,
  value,
  onPick,
}: {
  pc: { id: string; name: string; player?: string };
  value: Presence;
  onPick: (p: Presence) => void;
}) {
  return (
    <li className="flex items-center gap-3">
      <span className="min-w-0 flex-1 leading-tight">
        <span className="block truncate font-medium">{pc.name}</span>
        {pc.player && (
          <span className="block truncate text-xs text-muted">{pc.player}</span>
        )}
      </span>
      <PresencePick name={pc.name} value={value} onPick={onPick} />
    </li>
  );
}

function awayNote(att: Attendance, pcs: { id: string; name: string }[]) {
  const { absent, late } = missing(att, pcs);
  const names = (l: { name: string }[]) => l.map((p) => p.name).join(", ");
  return [
    absent.length
      ? `Away: ${names(absent)}. Their hooks and secrets stay parked tonight.`
      : "",
    late.length
      ? `Late: ${names(late)}. Plan a natural spot for them to arrive.`
      : "",
  ].filter(Boolean);
}

/** Start session: a popup asks who's at the table (everyone Here to start), then the session goes live. */
export function StartSession({
  sessionId,
  pcs,
  attendance = {},
  stop,
  label = "Start session",
}: {
  sessionId: string;
  pcs: { id: string; name: string; player?: string }[];
  attendance?: Attendance;
  stop?: (e: React.FormEvent) => void;
  label?: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useCloseWhenHidden(ref);
  const [att, setAtt] = useState<Attendance>(() =>
    Object.fromEntries(pcs.map((p) => [p.id, attendance[p.id] ?? "present"])),
  );
  const notes = awayNote(att, pcs);
  // Remembers the last choice on this laptop; unticked the very first time (usage test pick, Dec 10).
  const [record, setRecord] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => {
          setRecord(readRecordChoice());
          ref.current?.showModal();
        }}
        className="inline-flex min-h-9 items-center rounded-md bg-accent px-3 text-sm font-semibold text-accent-text hover:opacity-90"
      >
        {label}
      </button>
      <dialog ref={ref} aria-labelledby="start-h" className={dialogCls}>
        <form
          action={startSession}
          onSubmit={(e) => {
            stop?.(e);
            saveRecordChoice(record);
            if (record) void startRecording(sessionId);
          }}
          className="flex flex-col gap-4 p-5 text-sm"
        >
          <h2 id="start-h" className="text-lg font-semibold">
            Who&apos;s at the table?
          </h2>
          <input type="hidden" name="id" value={sessionId} />
          {pcs.length > 0 ? (
            <ul className="flex flex-col gap-2">
              {pcs.map((pc) => (
                <PresenceRow
                  key={pc.id}
                  pc={pc}
                  value={att[pc.id] ?? "present"}
                  onPick={(v) => setAtt({ ...att, [pc.id]: v })}
                />
              ))}
            </ul>
          ) : (
            <p className="text-muted">
              No PCs in this campaign yet. You can add them later.
            </p>
          )}
          {pcs.map((pc) => (
            <span key={pc.id} hidden>
              <input type="hidden" name="all" value={pc.id} />
              <input
                type="hidden"
                name={`at:${pc.id}`}
                value={att[pc.id] ?? "present"}
              />
            </span>
          ))}
          {notes.map((n) => (
            <p key={n} className="text-muted">
              {n}
            </p>
          ))}
          <p className="text-xs text-muted">
            You can change this any time during the session.
          </p>
          <label className="flex min-h-8 items-center gap-2 border-t border-border pt-3">
            <input
              type="checkbox"
              name="record"
              value="1"
              checked={record}
              onChange={(e) => setRecord(e.target.checked)}
              className="size-4 accent-[var(--accent)]"
            />
            Record the table on this laptop
          </label>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => ref.current?.close()}
              className="min-h-9 rounded-md border border-border px-3 font-medium hover:bg-surface-2"
            >
              Not yet
            </button>
            <button className="min-h-9 rounded-md bg-accent px-4 font-semibold text-accent-text hover:opacity-90">
              Start session
            </button>
          </div>
        </form>
      </dialog>
    </>
  );
}

/** Live: "4 here · 1 away" in Run's top bar; opens the same popup, saving each change as it's made. */
export function AttendanceChip({
  sessionId,
  pcs,
  attendance = {},
  onSave = setAttendance,
}: {
  sessionId: string;
  pcs: { id: string; name: string; player?: string }[];
  attendance?: Attendance;
  onSave?: (id: string, a: Attendance) => Promise<unknown>;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useCloseWhenHidden(ref);
  const [att, setAtt] = useState<Attendance>(() =>
    Object.fromEntries(pcs.map((p) => [p.id, attendance[p.id] ?? "present"])),
  );
  const [state, setState] = useState<"idle" | "saving" | "saved" | "error">(
    "idle",
  );
  if (!pcs.length) return null;
  const here = pcs.filter((p) => (att[p.id] ?? "present") === "present").length;
  const { absent, late } = missing(att, pcs);
  const pick = (pc: string, v: Presence) => {
    const next = { ...att, [pc]: v };
    setAtt(next);
    setState("saving");
    onSave(sessionId, next).then(
      () => setState("saved"),
      () => setState("error"),
    );
  };
  const summary = [
    `${here} here`,
    late.length ? `${late.length} late` : "",
    absent.length ? `${absent.length} away` : "",
  ]
    .filter(Boolean)
    .join(" · ");
  return (
    <>
      <button
        type="button"
        onClick={() => ref.current?.showModal()}
        title="Who's at the table"
        className="inline-flex min-h-11 shrink-0 items-center rounded-md border border-border bg-surface px-3 text-sm font-semibold hover:bg-surface-2 sm:min-h-9"
      >
        {summary}
      </button>
      <dialog ref={ref} aria-labelledby="att-h" className={dialogCls}>
        <div className="flex flex-col gap-4 p-5 text-sm">
          <div className="flex items-baseline justify-between gap-2">
            <h2 id="att-h" className="text-lg font-semibold">
              Who&apos;s at the table?
            </h2>
            <span className="text-xs text-muted" aria-live="polite">
              {state === "saving"
                ? "Saving…"
                : state === "saved"
                  ? "Saved"
                  : state === "error"
                    ? "Couldn't save. Tap again."
                    : ""}
            </span>
          </div>
          <ul className="flex flex-col gap-2">
            {pcs.map((pc) => (
              <PresenceRow
                key={pc.id}
                pc={pc}
                value={att[pc.id] ?? "present"}
                onPick={(v) => pick(pc.id, v)}
              />
            ))}
          </ul>
          {awayNote(att, pcs).map((n) => (
            <p key={n} className="text-muted">
              {n}
            </p>
          ))}
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => ref.current?.close()}
              className="min-h-9 rounded-md bg-accent px-4 font-semibold text-accent-text hover:opacity-90"
            >
              Done
            </button>
          </div>
        </div>
      </dialog>
    </>
  );
}

const RECORD_KEY = "dm-tool:record-at-start";
function readRecordChoice() {
  try {
    return localStorage.getItem(RECORD_KEY) === "1";
  } catch {
    return false;
  }
}
function saveRecordChoice(on: boolean) {
  try {
    localStorage.setItem(RECORD_KEY, on ? "1" : "0");
  } catch {}
}
