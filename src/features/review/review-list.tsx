"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, useTransition } from "react";
import { Markdown } from "@/lib/markdown";
import { Tabs } from "@/components/ui/tabs";
import { button, buttonQuiet, textarea } from "@/components/ui/styles";
import { decide } from "./actions";
import { fileToJpeg } from "./image";
import { pageLabel, type NoteItem, type ReviewItem } from "./format";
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
  const [pending, start] = useTransition();
  const here = usePathname();
  const laptop = item.shots.filter((s) => !s.phone);
  const phone = item.shots.filter((s) => s.phone);

  function act(decision: "approve" | "changes") {
    if (decision === "changes" && !note.trim() && !pics.length) return setError("Say what needs to change.");
    setError(null);
    start(async () => {
      const r = await decide({ issue: item.number, decision, note, shots: pics });
      if (!r.ok) return setError(r.error);
      onDecided(item.number, decision === "approve" ? "approved" : "changes");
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
      {item.pages.length > 0 && (
        <nav aria-label="Pages to try" className="flex flex-wrap items-center gap-2 px-4 pt-3 text-sm">
          <span className="text-muted">Try it:</span>
          {item.pages.map((p) => {
            const on = p.split(/[?#]/)[0] === here;
            return (
              <Link
                key={p}
                href={p}
                // Keep the Review panel open on the page, shrunk on phone so the page shows.
                onClick={() => setPanelMode(window.innerWidth < 640 ? "peek" : "open")}
                aria-current={on ? "page" : undefined}
                className={`inline-flex min-h-9 items-center gap-1.5 rounded-full border px-3 font-medium ${on ? "border-accent bg-accent/10 text-text" : "border-border bg-surface-2 text-accent hover:border-accent"}`}
              >
                {on ? "● Here: " : "Open "}
                {pageLabel(p)}
              </Link>
            );
          })}
        </nav>
      )}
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
            <label htmlFor={`note-${item.number}`}>{item.state === "changes" ? "Sent back. Add more, or approve now:" : "Note (needed for Needs changes)"}</label>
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
              className={textarea}
              placeholder="What should change? Paste a screenshot here, or add one below."
            />
            <span className="flex flex-wrap items-center gap-2 font-normal">
              <label className={`${buttonQuiet} cursor-pointer`}>
                Add screenshot
                <input
                  type="file"
                  accept="image/*"
                  multiple
                  className="sr-only"
                  onChange={(e) => {
                    if (e.target.files) void addFiles(e.target.files);
                    e.target.value = "";
                  }}
                />
              </label>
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
          </div>
          <div className="flex gap-2">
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
