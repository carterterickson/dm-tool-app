"use client";

import Link from "next/link";
import { useState, useSyncExternalStore, useTransition } from "react";
import { button, buttonQuiet } from "@/components/ui/styles";
import { typeDef } from "@/features/lore/registry";
import { byDay, diffSnapshots, type ActivityItem, type Change, type Snapshot } from "./diff";

const noSubscribe = () => () => {};

type Restore = (p: { worldId: string; id: number }) => Promise<unknown>;

const stamp = (iso: string) => new Date(iso).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
const errorText = (e: unknown) => (e instanceof Error ? e.message : "Couldn't restore it");

function ChangeRow({ c }: { c: Change }) {
  return (
    <li className="flex flex-col gap-1 border-t border-border py-2 first:border-t-0">
      <p className="eyebrow">
        {c.label}
        {c.dm && <span className="ml-1 normal-case">(DM only)</span>}
      </p>
      {c.lines ? (
        <pre className="overflow-x-auto rounded-md bg-surface-2 p-2 font-sans text-sm whitespace-pre-wrap">
          {c.lines.map((l, i) => (
            <span key={i} className={`block ${l.op === "del" ? "bg-bad/10 text-bad line-through" : l.op === "add" ? "bg-good/10 text-good" : "text-muted"}`}>
              <span aria-hidden className="mr-1 inline-block w-3 select-none">
                {l.op === "del" ? "−" : l.op === "add" ? "+" : " "}
              </span>
              <span className="sr-only">{l.op === "del" ? "Removed: " : l.op === "add" ? "Added: " : ""}</span>
              {l.text || " "}
            </span>
          ))}
        </pre>
      ) : (
        <p className="flex flex-wrap items-baseline gap-2 text-sm">
          <span className="text-bad line-through">
            <span className="sr-only">Was: </span>
            {c.before || "(empty)"}
          </span>
          <span aria-hidden className="text-muted">
            →
          </span>
          <span className="text-good">
            <span className="sr-only">Now: </span>
            {c.after || "(empty)"}
          </span>
        </p>
      )}
    </li>
  );
}

/** Version history for one entry (T-00.09.02): pick a version, see what changed since, restore it. */
export function VersionHistory({
  worldId,
  entityId,
  current,
  versions,
  restore,
  preview = false,
}: {
  worldId: string;
  entityId: string;
  current: Snapshot;
  versions: { id: number; at: string; snapshot: Snapshot }[];
  restore: Restore;
  preview?: boolean;
}) {
  const [picked, setPicked] = useState(versions[0]?.id ?? 0);
  const [msg, setMsg] = useState("");
  const [pending, start] = useTransition();
  const version = versions.find((v) => v.id === picked);
  const changes = version ? diffSnapshots(version.snapshot, current) : [];

  const go = () => {
    if (!version) return;
    setMsg("");
    start(async () => {
      try {
        if (!preview) await restore({ worldId, id: version.id });
        setMsg(`Restored the version from ${stamp(version.at)}. The version you replaced is saved at the top of this list.`);
      } catch (e) {
        setMsg(errorText(e));
      }
    });
  };

  if (!versions.length) {
    return <p className="rounded-lg border border-dashed border-border p-4 text-sm text-muted">No earlier versions yet. Each time you edit this entry, the version before your edits is kept here.</p>;
  }

  return (
    <div className="grid gap-4 md:grid-cols-[14rem_1fr]">
      <ol className="flex flex-col gap-1" aria-label="Versions">
        {versions.map((v) => (
          <li key={v.id}>
            <button
              type="button"
              aria-pressed={v.id === picked}
              onClick={() => {
                setPicked(v.id);
                setMsg("");
              }}
              className={`flex min-h-11 w-full flex-col items-start rounded-md border px-3 py-1.5 text-left text-sm ${v.id === picked ? "border-accent bg-accent-soft" : "border-border hover:bg-surface-2"}`}
            >
              <span className="font-medium">{stamp(v.at)}</span>
              {v.snapshot.name !== current.name && <span className="text-xs text-muted">as “{v.snapshot.name}”</span>}
            </button>
          </li>
        ))}
      </ol>
      <section className="flex flex-col gap-3 rounded-lg border border-border bg-surface p-4" aria-label="Changes since this version">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold">{version ? `Changed since ${stamp(version.at)}` : ""}</h2>
          <button type="button" className={`${button} min-h-9`} disabled={pending || !version || !changes.length} onClick={go}>
            Restore this version
          </button>
        </div>
        {changes.length === 0 ? <p className="text-sm text-muted">This version matches the current entry.</p> : <ul>{changes.map((c) => <ChangeRow key={c.label + (c.dm ? "-dm" : "")} c={c} />)}</ul>}
        {msg && (
          <p role="status" className="text-sm">
            {msg}{" "}
            {!preview && (
              <Link className="underline" href={`/w/${worldId}/lore/${entityId}`}>
                Open the entry
              </Link>
            )}
          </p>
        )}
      </section>
    </div>
  );
}

const KIND_LABEL = { new: "New", edited: "Edited", deleted: "Deleted" } as const;
const KIND_TONE = { new: "text-good", edited: "text-muted", deleted: "text-bad" } as const;

/** What changed this week (T-00.09.04) and the 30-day trash (T-00.09.03). */
export function WorldHistory({
  worldId,
  items,
  trash: initialTrash,
  restore,
  preview = false,
}: {
  worldId: string;
  items: ActivityItem[];
  trash: { id: number; entity_id: string; name: string; type: string; created_at: string }[];
  restore: Restore;
  preview?: boolean;
}) {
  const [trash, setTrash] = useState(initialTrash);
  const [back, setBack] = useState<{ id: string; name: string }[]>([]);
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  // The reader's own "today", known only in the browser.
  const today = useSyncExternalStore(noSubscribe, () => new Date().toDateString(), () => "");
  const days = byDay(items, today ? new Date(today) : null);

  const bringBack = (t: (typeof trash)[number]) => {
    setError("");
    start(async () => {
      try {
        if (!preview) await restore({ worldId, id: t.id });
        setTrash((all) => all.filter((x) => x.id !== t.id));
        setBack((all) => [...all, { id: t.entity_id, name: t.name }]);
      } catch (e) {
        setError(errorText(e));
      }
    });
  };

  return (
    <div className="flex flex-col gap-8">
      <section className="flex flex-col gap-3" aria-labelledby="week-h">
        <h2 id="week-h" className="text-lg font-semibold">
          This week
        </h2>
        {days.length === 0 && <p className="text-sm text-muted">Nothing changed in the last 7 days.</p>}
        {days.map(([day, list]) => (
          <div key={day} className="flex flex-col gap-1">
            <h3 className="eyebrow">{day}</h3>
            <ul className="flex flex-col divide-y divide-border rounded-lg border border-border bg-surface">
              {list.map((it, i) => (
                <li key={`${it.id}-${i}`} className="flex min-h-11 flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2 text-sm">
                  <span className={`w-16 shrink-0 text-xs font-medium ${KIND_TONE[it.kind]}`}>{KIND_LABEL[it.kind]}</span>
                  {it.kind === "deleted" ? (
                    <span className="min-w-0 flex-1 text-muted">{it.name}</span>
                  ) : (
                    <Link href={`/w/${worldId}/lore/${it.id}`} className="min-w-0 flex-1 font-medium hover:underline">
                      {it.name}
                    </Link>
                  )}
                  <span className="text-xs text-muted">{typeDef(it.type).label}</span>
                  {it.kind === "edited" && (
                    <Link href={`/w/${worldId}/lore/${it.id}/history`} className="text-xs text-muted underline">
                      History
                    </Link>
                  )}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </section>

      <section className="flex flex-col gap-3" aria-labelledby="trash-h">
        <div>
          <h2 id="trash-h" className="text-lg font-semibold">
            Trash
          </h2>
          <p className="text-sm text-muted">Deleted entries stay here for 30 days, with their DM notes, links and reveal state.</p>
        </div>
        {back.length > 0 && (
          <p role="status" className="text-sm text-good">
            Restored{" "}
            {back.map((b, i) => (
              <span key={b.id}>
                {i > 0 && ", "}
                <Link className="underline" href={`/w/${worldId}/lore/${b.id}`}>
                  {b.name}
                </Link>
              </span>
            ))}
            .
          </p>
        )}
        {trash.length === 0 ? (
          <p className="text-sm text-muted">The trash is empty.</p>
        ) : (
          <ul className="flex flex-col divide-y divide-border rounded-lg border border-border bg-surface" aria-label="Deleted entries">
            {trash.map((t) => (
              <li key={t.id} className="flex min-h-11 flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2 text-sm">
                <span className="min-w-0 flex-1 font-medium">{t.name}</span>
                <span className="text-xs text-muted">
                  {typeDef(t.type).label} · deleted {stamp(t.created_at)}
                </span>
                <button type="button" className={`${buttonQuiet} min-h-9 px-3`} disabled={pending} onClick={() => bringBack(t)}>
                  Restore
                </button>
              </li>
            ))}
          </ul>
        )}
        {error && (
          <p role="alert" className="text-sm text-bad">
            {error}
          </p>
        )}
      </section>
    </div>
  );
}
