"use client";

import { useState, useTransition } from "react";
import { RelationshipAi } from "./relationship-ai-options";
import { suggestRelationship, type RelOption } from "./relationship-ai";
import { KINDS, type RelRow, type TableRel } from "./relations";
import type { RelInput } from "./relationship-actions";

const ATTITUDES = [3, 2, 1, 0, -1, -2, -3];
export const attitudeText = (n: number) => (n > 0 ? `+${n} warm` : n < 0 ? `${n} hostile` : "0 neutral");
const field = "min-h-9 rounded-md border border-border bg-surface px-2 text-base sm:text-sm";

/** Add a typed relationship (T-01.05.01): who, kind, how it reads both ways, attitude, since, note. */
export function RelationshipForm({
  worldId,
  rows,
  from: initialFrom,
  onAdd,
  call,
}: {
  /** Stand-in for the AI call (dev previews). */
  call?: typeof suggestRelationship;
  worldId: string;
  rows: RelRow[];
  from?: string;
  onAdd: (input: RelInput) => Promise<TableRel>;
}) {
  const [from, setFrom] = useState(initialFrom ?? "");
  const [to, setTo] = useState("");
  const [kind, setKind] = useState<string>("other");
  const [label, setLabel] = useState("");
  const [reverse, setReverse] = useState("");
  const [attitude, setAttitude] = useState(0);
  const [since, setSince] = useState("");
  const [note, setNote] = useState("");
  const [msg, setMsg] = useState("");
  const [pending, start] = useTransition();
  const people = [...rows].sort((a, b) => a.name.localeCompare(b.name));
  const nameOf = (id: string) => rows.find((r) => r.id === id)?.name ?? "";
  // Kind and Attitude count as the DM's choice once they change them; until then the AI picks (note #432).
  const [kindSet, setKindSet] = useState(false);
  const [attitudeSet, setAttitudeSet] = useState(false);
  const fill = (o: RelOption) => {
    // A Kind or Attitude the DM chose stays, even if they changed it after asking (Codex on #497).
    if (!kindSet) setKind(o.kind);
    if (!attitudeSet) setAttitude(o.attitude);
    setLabel(o.label);
    setReverse(o.reverse);
    if (o.since) setSince(o.since);
    setNote(o.note);
  };
  const ask = (previous: string[]) =>
    (call ?? suggestRelationship)({
      worldId,
      from,
      to,
      kind: kindSet ? kind : null,
      attitude: attitudeSet ? attitude : null,
      label,
      reverse,
      note,
      previous,
    });

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!from || !to || from === to) return setMsg("Pick two different entries.");
    start(async () => {
      try {
        await onAdd({ worldId, from, to, kind, label, reverse, attitude, note, since });
        setMsg("Added.");
        setTo("");
        setLabel("");
        setReverse("");
        setNote("");
        setSince("");
        setAttitude(0);
        setKind("other");
        setKindSet(false);
        setAttitudeSet(false);
      } catch (err) {
        setMsg(err instanceof Error ? err.message : "Couldn’t add it.");
      }
    });
  };

  return (
    <details className="rounded-lg border border-border bg-surface p-4 text-sm">
      <summary className="cursor-pointer font-medium">Add a relationship</summary>
      <form onSubmit={submit} className="mt-3 grid gap-3 sm:grid-cols-2">
        <label className="flex flex-col gap-1">
          From
          <select aria-label="From" value={from} onChange={(e) => setFrom(e.target.value)} className={field} required>
            <option value="">Pick someone</option>
            {people.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1">
          To
          <select aria-label="To" value={to} onChange={(e) => setTo(e.target.value)} className={field} required>
            <option value="">Pick someone</option>
            {people
              .filter((r) => r.id !== from)
              .map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
          </select>
        </label>
        <label className="flex flex-col gap-1">
          Kind
          <select aria-label="Kind" value={kind} onChange={(e) => (setKind(e.target.value), setKindSet(true))} className={field}>
            {KINDS.map((k) => (
              <option key={k.key} value={k.key}>
                {k.label}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1">
          Attitude
          <select aria-label="Attitude" value={attitude} onChange={(e) => (setAttitude(Number(e.target.value)), setAttitudeSet(true))} className={field}>
            {ATTITUDES.map((n) => (
              <option key={n} value={n}>
                {attitudeText(n)}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1">
          From’s side reads
          <input value={label} onChange={(e) => setLabel(e.target.value)} placeholder="owes 300 gp" maxLength={120} className={field} />
        </label>
        <label className="flex flex-col gap-1">
          Other side reads
          <input value={reverse} onChange={(e) => setReverse(e.target.value)} placeholder="is owed 300 gp (blank: worked out)" maxLength={120} className={field} />
        </label>
        <label className="flex flex-col gap-1">
          Since
          <input value={since} onChange={(e) => setSince(e.target.value)} placeholder="e.g. 3 Thaw 1490" maxLength={120} className={field} />
        </label>
        <label className="flex flex-col gap-1 sm:col-span-2">
          Note
          <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={2} maxLength={2000} className={`${field} py-1`} />
        </label>
        {from && to && (
          <div className="sm:col-span-2">
            <RelationshipAi key={`${from}:${to}`} fromName={nameOf(from)} toName={nameOf(to)} ask={ask} onPick={fill} />
          </div>
        )}
        <div className="flex items-center gap-3 sm:col-span-2">
          <button type="submit" disabled={pending} className="min-h-9 rounded-md bg-accent px-3 text-sm font-medium text-accent-text disabled:opacity-60">
            {pending ? "Adding…" : "Add relationship"}
          </button>
          <p role="status" className="text-muted">
            {msg}
          </p>
        </div>
      </form>
    </details>
  );
}
