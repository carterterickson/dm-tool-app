"use client";

import { useState, useTransition } from "react";
import { Markdown } from "@/lib/markdown";
import { Tabs } from "@/components/ui/tabs";
import { button, buttonQuiet, textarea } from "@/components/ui/styles";
import { decide } from "./actions";
import { captureViewport } from "./capture";
import { fileToJpeg } from "./image";
import { type Decision, type NoteItem, type ReviewItem } from "./format";
import { setPanelMode } from "./panel-state";

const shotSrc = (path: string) => `/api/review/shot?path=${encodeURIComponent(path)}`;
const KIND = { pr: "Pull request", check: "Check", decision: "Decision" } as const;
const ago = (iso: string) => {
  const m = Math.round((Date.now() - Date.parse(iso)) / 60000);
  if (m < 60) return `${Math.max(m, 1)} min ago`;
  if (m < 48 * 60) return `${Math.round(m / 60)} h ago`;
  return `${Math.round(m / 1440)} days ago`;
};

/** Carter's Review list: everything waiting on him, with screenshots and two buttons. */
export function ReviewList({
  items: initial,
  done,
  notes,
  repo,
  onWaiting,
}: {
  items: ReviewItem[];
  done: ReviewItem[];
  notes: NoteItem[];
  repo: string;
  /** Tells the floating panel's button how many are still waiting. */
  onWaiting?: (n: number) => void;
}) {
  const [items, setItems] = useState(initial);
  const waiting = items.filter((i) => i.state === "waiting");
  const changes = items.filter((i) => i.state === "changes");
  const blocked = items.filter((i) => i.state === "blocked");
  const skipped = items.filter((i) => i.state === "skipped");
  const decided = [...items.filter((i) => i.state === "approved"), ...done];
  const update = (n: number, state: ReviewItem["state"]) => {
    const next = items.map((i) => (i.number === n ? { ...i, state } : i));
    setItems(next);
    onWaiting?.(next.filter((i) => i.state === "waiting").length);
  };

  const list = (xs: ReviewItem[], empty: string) =>
    xs.length ? (
      <ol className="flex flex-col gap-4">
        {xs.map((i) => (
          <li key={i.number}>
            <ReviewCard item={i} repo={repo} onDecided={update} />
          </li>
        ))}
      </ol>
    ) : (
      <p className="rounded-lg border border-dashed border-border p-6 text-center text-sm text-muted">{empty}</p>
    );

  return (
    <div className="@container">
    <Tabs
      label="Review"
      tabs={[
        { key: "waiting", label: `Waiting (${waiting.length})`, content: list(waiting, "Nothing waiting on you.") },
        { key: "changes", label: `Sent back (${changes.length})`, content: list(changes, "Nothing sent back for changes.") },
        ...(skipped.length ? [{ key: "skipped", label: `Skipped (${skipped.length})`, content: list(skipped, "") }] : []),
        ...(blocked.length ? [{ key: "blocked", label: `Blocked (${blocked.length})`, content: list(blocked, "") }] : []),
        { key: "done", label: "Done", content: list(decided, "Nothing approved yet.") },
        { key: "notes", label: `My notes (${notes.filter((n) => n.open).length})`, content: <NoteList notes={notes} /> },
      ]}
    />
    </div>
  );
}

function ReviewCard({ item, repo, onDecided }: { item: ReviewItem; repo: string; onDecided: (n: number, s: ReviewItem["state"]) => void }) {
  const [note, setNote] = useState("");
  const [pics, setPics] = useState<string[]>([]);
  const addFiles = async (files: Iterable<File>) => {
    const out = (await Promise.all([...files].map((f) => fileToJpeg(f)))).filter((x): x is string => Boolean(x));
    setPics((p) => [...p, ...out].slice(0, 4));
  };
  const [error, setError] = useState<string | null>(null);
  const [snapping, setSnapping] = useState(false);
  const snap = async () => {
    setSnapping(true);
    const shot = await captureViewport();
    setSnapping(false);
    if (shot) setPics((p) => [...p, shot].slice(0, 4));
    else setError("Couldn't capture this screen. Paste a screenshot instead.");
  };
  const [pending, start] = useTransition();
  const laptop = item.shots.filter((s) => !s.phone);
  const phone = item.shots.filter((s) => s.phone);

  function act(decision: Decision) {
    if (decision === "changes" && !note.trim() && !pics.length) return setError("Say what needs to change.");
    setError(null);
    start(async () => {
      // Skip's note is its optional reason, e.g. "waiting on the Tripo fix".
      const r = await decide({ issue: item.number, decision, note, shots: pics });
      if (!r.ok) return setError(r.error);
      if (decision === "skip" || decision === "unskip") {
        setNote("");
        setPics([]);
      }
      onDecided(item.number, r.state as ReviewItem["state"]);
    });
  }

  return (
    <article aria-labelledby={`r-${item.number}`} className="rounded-lg border border-border bg-surface">
      <header className="flex flex-wrap items-baseline gap-x-3 gap-y-1 border-b border-border px-4 py-3">
        <span className="eyebrow">{KIND[item.kind]}</span>
        <h2 id={`r-${item.number}`} className="order-last min-w-0 basis-full text-base font-semibold @xl:order-none @xl:basis-0 @xl:flex-1">
          {item.title}
        </h2>
        <span className="ml-auto flex gap-3 text-sm text-muted @xl:ml-0">
          {item.pr && (
            <a className="text-accent underline-offset-2 hover:underline" href={`https://github.com/${repo}/pull/${item.pr}`} target="_blank" rel="noreferrer">
              PR #{item.pr}
            </a>
          )}
          <a className="underline-offset-2 hover:underline" href={item.url} target="_blank" rel="noreferrer">
            #{item.number}
          </a>
          <span>{ago(item.updatedAt)}</span>
        </span>
      </header>
      <div className="flex flex-col gap-4 p-4 @4xl:flex-row">
        <div className="min-w-0 flex-1 text-sm">{item.text ? <Markdown text={item.text} links onLink={() => setPanelMode(window.innerWidth < 640 ? "peek" : "open")} /> : <p className="text-muted">No description.</p>}</div>
        {item.shots.length > 0 && (
          <div className="flex flex-col gap-3 @4xl:w-[58%]">
            {laptop.length > 0 && (
              <div className="grid gap-3 @xl:grid-cols-2">
                {laptop.map((s) => (
                  <Shot key={s.path} label={s.label} path={s.path} />
                ))}
              </div>
            )}
            {phone.length > 0 && (
              <div className="grid grid-cols-2 gap-3 @xl:grid-cols-4">
                {phone.map((s) => (
                  <Shot key={s.path} label={s.label} path={s.path} />
                ))}
              </div>
            )}
          </div>
        )}
      </div>
      {item.state === "approved" ? (
        <p className="border-t border-border px-4 py-3 text-sm font-semibold text-good">✓ Approved</p>
      ) : (
        <footer className="flex flex-col gap-2 border-t border-border px-4 py-3 @xl:flex-row @xl:items-end">
          <div className="flex min-w-0 flex-1 flex-col gap-1 text-sm font-medium">
            <label htmlFor={`note-${item.number}`}>{item.state === "skipped"
                ? "Skipped for now. Unskip when you can test it, or answer now:"
                : item.state === "changes"
                  ? "Sent back. Add more, or approve now:"
                  : "Note"}</label>
            <div className="relative">
              <textarea
                id={`note-${item.number}`}
                rows={2}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                onPaste={(e) => {
                  const files = [...e.clipboardData.files].filter((f) => f.type.startsWith("image/"));
                  if (files.length) {
                    e.preventDefault();
                    void addFiles(files);
                  }
                }}
                className={`${textarea} w-full pr-12`}
                placeholder="What should change? (For Skip: why, if you like.)"
              />
            <button
              type="button"
              onClick={() => void snap()}
              disabled={snapping || pics.length >= 4}
              aria-label="Add a screenshot of this screen"
              title="Add a screenshot of this screen"
              className="absolute top-1.5 right-1.5 grid size-8 place-items-center rounded-md border border-border bg-surface-2 text-muted hover:border-accent hover:text-accent disabled:opacity-50"
            >
              <svg aria-hidden="true" viewBox="0 0 24 24" className={`size-4 ${snapping ? "animate-pulse" : ""}`} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M4 8h3l2-3h6l2 3h3v11H4z" />
                <circle cx="12" cy="13" r="3.5" />
              </svg>
            </button>
            </div>
            {pics.length > 0 && (
            <span className="flex flex-wrap items-center gap-2 font-normal">
              {pics.map((src, i) => (
                <span key={i} className="relative">
                  {/* eslint-disable-next-line @next/next/no-img-element -- a local preview */}
                  <img loading="lazy" decoding="async" src={src} alt={`Attached screenshot ${i + 1}`} className="h-14 rounded border border-border" />
                  <button
                    type="button"
                    aria-label={`Remove screenshot ${i + 1}`}
                    onClick={() => setPics((p) => p.filter((_, j) => j !== i))}
                    className="absolute -top-2 -right-2 grid size-6 place-items-center rounded-full border border-border bg-surface text-xs"
                  >
                    ✕
                  </button>
                </span>
              ))}
            </span>
            )}
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              className={`${buttonQuiet} flex-1`}
              disabled={pending}
              onClick={() => act(item.state === "skipped" ? "unskip" : "skip")}
              title={item.state === "skipped" ? "Put it back in Waiting" : "Can't test this yet: set it aside"}
            >
              {item.state === "skipped" ? "Unskip" : "Skip"}
            </button>
            <button type="button" className={`${buttonQuiet} flex-1`} disabled={pending} onClick={() => act("changes")}>
              {item.kind === "decision" ? "Something else" : "Needs changes"}
            </button>
            <button type="button" className={`${button} flex-1`} disabled={pending} onClick={() => act("approve")}>
              {pending ? "Saving…" : item.kind === "decision" ? "Go with it" : "Approve"}
            </button>
          </div>
          {error && (
            <p role="alert" className="text-sm text-bad @xl:basis-full">
              {error}
            </p>
          )}
        </footer>
      )}
    </article>
  );
}

function Shot({ label, path }: { label: string; path: string }) {
  return (
    <figure className="flex flex-col gap-1">
      <a href={shotSrc(path)} target="_blank" rel="noreferrer" className="block overflow-hidden rounded-md border border-border bg-surface-2">
        {/* eslint-disable-next-line @next/next/no-img-element -- private repo image through our proxy */}
        <img src={shotSrc(path)} alt={label} loading="lazy" className="w-full" />
      </a>
      <figcaption className="text-xs text-muted">{label}</figcaption>
    </figure>
  );
}

function NoteList({ notes }: { notes: NoteItem[] }) {
  if (!notes.length) return <p className="rounded-lg border border-dashed border-border p-6 text-center text-sm text-muted">No notes yet. Use ✎ Note on any page.</p>;
  return (
    <ul className="divide-y divide-border rounded-lg border border-border bg-surface">
      {notes.map((n) => (
        <li key={n.number} className="flex flex-wrap items-baseline gap-x-3 gap-y-1 px-4 py-3 text-sm">
          <span className={`font-mono text-xs ${n.open ? "text-warn" : "text-good"}`}>{n.open ? "Open" : "Done"}</span>
          <a href={n.url} target="_blank" rel="noreferrer" className="min-w-0 flex-1 font-medium hover:underline">
            {n.title}
          </a>
          {n.path && <span className="max-w-full truncate font-mono text-xs text-muted">{n.path}</span>}
          <span className="text-xs text-muted">{ago(n.updatedAt)}</span>
        </li>
      ))}
    </ul>
  );
}
