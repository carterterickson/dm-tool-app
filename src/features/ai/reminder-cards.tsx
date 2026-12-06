"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { buttonQuiet } from "@/components/ui/styles";
import type { StoredReminder } from "./data";
import { findReminders, setReminderStatus } from "./reminders";

type Props = { campaignId: string; sessionId: string; initial: StoredReminder[]; ready: boolean; why?: string };

/** Smart reminders on the prep sheet (F-11.04): AI-picked things from earlier sessions, each with its source. */
export function ReminderCards({ campaignId, sessionId, initial, ready, why }: Props) {
  const [items, setItems] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const find = () =>
    start(async () => {
      setError(null);
      setNote(null);
      const r = await findReminders({ campaignId, sessionId });
      if (!r.ok) return setError(r.error);
      // Keep reminders snoozed from earlier sessions; replace this session's open ones.
      setItems((x) => [...x.filter((i) => i.session_id !== sessionId), ...r.reminders]);
      if (!r.reminders.length) setNote("Nothing from earlier sessions stood out for this one.");
    });

  const mark = (r: StoredReminder, status: "done" | "dismissed" | "snoozed") =>
    start(async () => {
      const res = await setReminderStatus({ id: r.id, status, sessionId });
      if (!res.ok) return setError(res.error ?? "Couldn't update it.");
      setItems((x) => x.filter((i) => i.id !== r.id));
      setNote(status === "snoozed" ? "Snoozed: it comes back on the next session's prep." : null);
    });

  return (
    <section className="rounded-lg border border-border bg-surface p-4" aria-labelledby="reminders-h" data-testid="reminders">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 id="reminders-h" className="text-lg font-semibold">Don&rsquo;t forget</h2>
          <p className="text-sm text-muted">Things from earlier sessions that matter for this one.</p>
        </div>
        {ready && (
          <button type="button" onClick={find} disabled={pending} className={`${buttonQuiet} min-h-9 px-3`}>
            {pending ? "Looking…" : items.some((i) => i.session_id === sessionId) ? "Look again" : "Find reminders"}
          </button>
        )}
      </div>
      {!ready && (
        <p className="mt-2 text-sm text-muted">
          {why ?? "AI is off."} <Link href="/ai" className="text-accent underline">AI settings</Link>
        </p>
      )}
      {error && <p role="alert" className="mt-2 text-sm text-bad">{error}</p>}
      {note && <p role="status" className="mt-2 text-sm text-muted">{note}</p>}
      {items.length > 0 && (
        <ul className="mt-3 flex flex-col gap-2" aria-label="Reminders">
          {items.map((r) => (
            <li key={r.id} className="flex flex-col gap-1 rounded-md border border-border bg-bg p-3">
              <p className="font-medium">
                {r.session_id !== sessionId && <span className="mr-2 rounded bg-accent-soft px-1.5 py-0.5 text-xs text-accent">Snoozed</span>}
                {r.text}
              </p>
              {r.why && <p className="text-sm text-muted">{r.why}</p>}
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                <span className="text-muted">From:</span>
                {r.sources.map((s) => (
                  <Link key={s.kind + s.id} href={s.href} className="text-accent hover:underline">{s.label}</Link>
                ))}
              </div>
              <div className="mt-1 flex flex-wrap gap-2 print:hidden">
                <button type="button" disabled={pending} onClick={() => mark(r, "done")} className={`${buttonQuiet} min-h-9 px-3`}>Got it</button>
                <button type="button" disabled={pending} onClick={() => mark(r, "snoozed")} className={`${buttonQuiet} min-h-9 px-3`}>Next session</button>
                <button type="button" disabled={pending} onClick={() => mark(r, "dismissed")} className={`${buttonQuiet} min-h-9 px-3`}>Not relevant</button>
              </div>
            </li>
          ))}
        </ul>
      )}
      {ready && items.length === 0 && !error && !note && <p className="mt-2 text-sm text-muted">AI reads your threads, consequences, secrets and old logs against this prep. Nothing changes your notes.</p>}
    </section>
  );
}
