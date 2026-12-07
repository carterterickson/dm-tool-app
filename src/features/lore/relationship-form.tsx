"use client";

import { useState, useTransition } from "react";
import { useFieldAi } from "@/features/ai/field-ai";
import { splitOption } from "@/features/ai/setup-suggest-kinds";
import { KINDS, type RelRow, type TableRel } from "./relations";
import type { RelInput } from "./relationship-actions";

const ATTITUDES = [3, 2, 1, 0, -1, -2, -3];
export const attitudeText = (n: number) => (n > 0 ? `+${n} warm` : n < 0 ? `${n} hostile` : "0 neutral");
const field = "min-h-9 rounded-md border border-border bg-surface px-2 text-sm";

/** Add a typed relationship (T-01.05.01): who, kind, how it reads both ways, attitude, since, note. */
export function RelationshipForm({
  worldId,
  rows,
  from: initialFrom,
  onAdd,
}: {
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
  const ai = useFieldAi({
    label: "Relationship",
    cta: "Suggest how they know each other",
    input: () => ({
      worldId,
      kind: "Relationship between two entries in the world",
      name: `${nameOf(from)} and ${nameOf(to)}`,
      summary: "",
      known: Object.fromEntries(
        [
          ["From", nameOf(from)],
          ["To", nameOf(to)],
          ["Kind", KINDS.find((k) => k.key === kind)?.label ?? ""],
          ["Attitude (-3 hostile to +3 devoted)", String(attitude)],
          ["Label so far", label],
          ["Note so far", note],
        ].filter(([, v]) => v),
      ),
      ask: [
        {
          key: "history",
          label: "How they know each other",
          hint: `Written as: what ${nameOf(from) || "the first"} is to ${nameOf(to) || "the second"} (a short label, under 8 words, like "owes 300 gp") | the same from the other side (under 8 words) | one or two sentences of shared history with a tension the DM can use at the table.`,
          secret: false,
          long: false,
        },
      ],
    }),
    onPick: (o) => {
      const [a, b = "", c = ""] = splitOption(o);
      setLabel(a.slice(0, 120));
      if (b) setReverse(b.slice(0, 120));
      if (c) setNote(c.slice(0, 2000));
    },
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
          <select aria-label="Kind" value={kind} onChange={(e) => setKind(e.target.value)} className={field}>
            {KINDS.map((k) => (
              <option key={k.key} value={k.key}>
                {k.label}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1">
          Attitude
          <select aria-label="Attitude" value={attitude} onChange={(e) => setAttitude(Number(e.target.value))} className={field}>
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
          <input value={since} onChange={(e) => setSince(e.target.value)} placeholder="3 Thaw 1490" maxLength={120} className={field} />
        </label>
        <label className="flex flex-col gap-1 sm:col-span-2">
          Note
          <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={2} maxLength={2000} className={`${field} py-1`} />
        </label>
        {from && to && (
          <div className="flex flex-col gap-1 sm:col-span-2">
            {ai.wide}
            {ai.list}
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
