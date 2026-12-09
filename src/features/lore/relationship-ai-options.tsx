"use client";

import { useState, useTransition } from "react";
import { gist, hasMore } from "@/features/ai/gist";
import { QuillIcon } from "@/features/create/rollers";
import type { RelAiResult, RelOption } from "./relationship-ai";
import { attitudeText } from "./relationship-form";
import { KINDS } from "./relations";

const tag = "rounded border border-border bg-surface-2 px-1.5 text-xs font-medium text-muted";

/**
 * "Suggest how they know each other" (note #432): three options, each filling the whole form —
 * Kind, Attitude, both sides, Since and Note. Picking one fills the boxes; nothing is saved until
 * Add relationship. The list stays open with the one in use marked, so the DM can switch.
 */
export function RelationshipAi({ fromName, toName, ask, onPick }: { fromName: string; toName: string; ask: (previous: string[]) => Promise<RelAiResult>; onPick: (o: RelOption) => void }) {
  const [options, setOptions] = useState<RelOption[]>([]);
  const [picked, setPicked] = useState(-1);
  const [error, setError] = useState("");
  const [open, setOpen] = useState(false);
  const [busy, start] = useTransition();

  const run = () => {
    setError("");
    setOpen(true);
    start(async () => {
      const r = await ask(options.map((o) => `${o.label} / ${o.reverse}`)).catch(() => ({ ok: false as const, error: "Couldn't reach the AI. Try again." }));
      if (r.ok) {
        setOptions(r.options);
        setPicked(-1);
      } else setError(r.error);
    });
  };

  return (
    <div className="flex flex-col gap-1.5">
      <button
        type="button"
        onClick={run}
        disabled={busy}
        aria-busy={busy}
        className="inline-flex min-h-9 items-center gap-1.5 self-start rounded-md px-2 text-sm font-medium text-accent hover:bg-surface-2 disabled:opacity-60"
      >
        <QuillIcon size={14} className={busy ? "animate-pulse" : ""} />
        {busy ? "Thinking…" : options.length ? "Three more" : "Suggest how they know each other"}
      </button>
      {open && (
        <div role="group" aria-label="AI suggestions" className="flex flex-col gap-1.5">
          {busy && <span className="text-xs text-muted">Thinking… (about 10 seconds)</span>}
          {error && (
            <span role="alert" className="text-sm text-bad">
              {error}
            </span>
          )}
          {!busy &&
            options.map((o, i) => (
              <RelCard
                key={`${o.label}-${i}`}
                o={o}
                fromName={fromName}
                toName={toName}
                picked={picked === i}
                onPick={() => {
                  onPick(o);
                  setPicked(i);
                }}
              />
            ))}
          {!busy && options.length > 0 && (
            <span className="flex gap-3 text-xs">
              <button type="button" onClick={run} className="min-h-9 font-medium text-accent hover:underline">
                Three more
              </button>
              <button type="button" onClick={() => setOpen(false)} className="min-h-9 text-muted hover:underline">
                Close
              </button>
            </span>
          )}
        </div>
      )}
    </div>
  );
}

function RelCard({ o, fromName, toName, picked, onPick }: { o: RelOption; fromName: string; toName: string; picked: boolean; onPick: () => void }) {
  const [all, setAll] = useState(false);
  const more = hasMore(o.note, 140);
  return (
    <div className={`flex flex-col gap-1.5 rounded-md border p-3 ${picked ? "border-accent bg-accent/5" : "border-border bg-surface"}`}>
      <div className="flex flex-wrap items-center gap-1.5">
        <span className={tag}>{KINDS.find((k) => k.key === o.kind)?.label ?? o.kind}</span>
        <span className={tag}>{attitudeText(o.attitude)}</span>
        {o.since && <span className={tag}>since {o.since}</span>}
      </div>
      <dl className="grid grid-cols-[auto_1fr] gap-x-2 gap-y-0.5 text-sm">
        <dt className="max-w-[9rem] truncate font-medium">{fromName}</dt>
        <dd>
          <span aria-hidden className="text-muted">→ </span>
          {o.label}
        </dd>
        <dt className="max-w-[9rem] truncate font-medium">{toName}</dt>
        <dd>
          <span aria-hidden className="text-muted">→ </span>
          {o.reverse || <span className="text-muted">(worked out)</span>}
        </dd>
      </dl>
      {o.note && (
        <p className="text-sm text-muted">
          {more && !all ? gist(o.note, 140) : o.note}{" "}
          {more && (
            <button type="button" aria-expanded={all} onClick={() => setAll((v) => !v)} className="text-xs font-medium text-accent hover:underline">
              {all ? "Less" : "Read all"}
            </button>
          )}
        </p>
      )}
      <button
        type="button"
        onClick={onPick}
        aria-pressed={picked}
        className={`inline-flex min-h-9 items-center self-start rounded-md px-3 text-xs font-semibold ${picked ? "text-accent" : "bg-accent text-accent-text hover:opacity-90"}`}
      >
        {picked ? "✓ In use. Change any box above" : "Use this"}
      </button>
    </div>
  );
}
