"use client";

import { useState, useTransition } from "react";
import type { PrepBlock } from "@/features/blocks/catalog";
import { blockMeta, TypeBadge } from "@/features/blocks/blocks-shelf";
import { useFieldAi } from "@/features/ai/field-ai";
import { suggestFields } from "@/features/ai/field-suggest";
import { QuillIcon } from "@/features/create/rollers";
import { MentionTextarea } from "@/features/lore/mention-textarea";
import type { SearchEntry } from "@/features/lore/search";
import { input as inputCls } from "@/components/ui/styles";
import { START_QUESTIONS, startTests, type StartPlan } from "./plan";
import type { AiCtx } from "./prep-plan";
import type { StartPitchInput, StartPitchResult } from "./start-ai";

const EMPTY: StartPlan = { title: "", where: "", happening: "", tie: "", choice: "", senses: "" };
export type PitchCall = (i: StartPitchInput) => Promise<StartPitchResult>;
export type TestCtx = { spotlight: string[]; pcs: string[]; threads: string[] };

/** The 4 tests as a row of marks: ✓ passes, ○ not yet. */
function Tests({ plan, ctx, label }: { plan: Partial<StartPlan>; ctx: TestCtx; label: string }) {
  const tests = startTests(plan, ctx);
  return (
    <ul aria-label={label} className="flex flex-wrap gap-x-3 gap-y-1 text-xs">
      {tests.map((t) => (
        <li key={t.key} className={t.ok ? "text-good" : "text-muted"}>
          <span aria-hidden>{t.ok ? "✓" : "○"}</span> {t.label}
          <span className="sr-only">{t.ok ? ": passes" : ": not yet"}</span>
        </li>
      ))}
    </ul>
  );
}

/** One pitch: the opening's name and all five answers, so it can be judged at a glance. */
function PitchCard({ p, ctx, onUse, chosen }: { p: StartPlan; ctx: TestCtx; onUse: () => void; chosen: boolean }) {
  return (
    <li aria-label={p.title} className={`flex flex-col gap-1.5 rounded-lg border p-3 ${chosen ? "border-accent bg-accent-soft" : "border-border"}`}>
      <p className="font-semibold">{p.title}</p>
      <dl className="grid gap-x-3 gap-y-0.5 text-sm sm:grid-cols-[7.5rem_minmax(0,1fr)]">
        {(
          [
            ["Where", p.where],
            ["Happening", p.happening],
            ["Ties to", p.tie],
            ["First choice", p.choice],
            ["Senses", p.senses],
          ] as const
        ).map(([k, v]) =>
          v ? (
            <div key={k} className="contents">
              <dt className="text-xs font-semibold text-muted sm:pt-0.5">{k}</dt>
              <dd className={k === "Senses" ? "italic" : ""}>{v}</dd>
            </div>
          ) : null,
        )}
      </dl>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Tests plan={p} ctx={ctx} label={`Tests for ${p.title}`} />
        <button type="button" onClick={onUse} className="min-h-9 rounded-md border border-accent px-3 text-sm font-medium text-accent hover:bg-surface-2">
          {chosen ? "Using this one" : "Use this one"}
        </button>
      </div>
    </li>
  );
}

/**
 * Strong start (Carter's pick B, Dec 7): the AI pitches three openings from the campaign, each with
 * where, what's happening, the thread or PC goal, the first choice and the senses, plus the 4 tests.
 * Picking one fills the five answers; the read-aloud is drafted from them and saved on the first block.
 */
export function StrongStartStep({
  first,
  value,
  onChange,
  readAloud,
  onReadAloud,
  ctx,
  pitchInput,
  pitch,
  ai,
  suggest = suggestFields,
  worldId,
  searchIndex,
}: {
  first?: PrepBlock;
  value?: StartPlan;
  onChange: (v: StartPlan) => void;
  readAloud: string;
  onReadAloud: (t: string) => void;
  ctx: TestCtx;
  pitchInput: () => Omit<StartPitchInput, "worldId" | "campaignId" | "previous">;
  pitch?: PitchCall;
  ai: AiCtx;
  suggest?: typeof suggestFields;
  worldId: string;
  searchIndex: SearchEntry[];
}) {
  const v = value ?? EMPTY;
  const [pitches, setPitches] = useState<StartPlan[]>([]);
  const [error, setError] = useState("");
  const [busy, start] = useTransition();
  const [read, setRead] = useState(readAloud);
  const [readFor, setReadFor] = useState(first?.id);
  if (readFor !== first?.id) {
    setReadFor(first?.id);
    setRead(readAloud);
  }

  const ask = () => {
    if (!ai || !pitch) return;
    setError("");
    start(async () => {
      const r = await pitch({ ...pitchInput(), worldId: ai.worldId, campaignId: ai.campaignId, previous: pitches.map((p) => p.title) }).catch(() => ({ ok: false as const, error: "Couldn't reach the AI. Try again." }));
      if (r.ok) setPitches(r.pitches);
      else setError(r.error);
    });
  };

  const known = (): Record<string, string> =>
    Object.fromEntries(
      START_QUESTIONS.map((q) => [q.label, v[q.key]] as const)
        .filter(([, t]) => t.trim())
        .concat(first ? [["Opening block", `${first.name}. ${first.summary}`]] : []),
    );
  const draft = useFieldAi({
    label: "Read aloud",
    cta: "Draft from the answers",
    call: suggest,
    onPick: (t) => {
      setRead(t);
      onReadAloud(t);
    },
    input: () => ({
      worldId: ai?.worldId ?? worldId,
      campaignId: ai?.campaignId,
      kind: "Strong start: the read-aloud that opens tonight's session",
      name: v.title || first?.name || "",
      summary: v.happening,
      known: known(),
      ask: [{ key: "read_aloud", label: "Read aloud", hint: "Up to 4 sentences, present tense, starting mid-action. Use the senses given. End on the moment the players must choose; never say what they feel or do.", secret: false, long: true }],
    }),
  });

  if (!first) return <p className="rounded-lg bg-surface-2 px-3 py-2 text-sm text-muted">Pick tonight&rsquo;s blocks first. The first one is your strong start.</p>;
  const m = blockMeta(first);
  return (
    <div className="flex flex-col gap-4">
      <section aria-label="Opening block" className="flex items-center gap-3 rounded-lg border border-border px-3 py-2">
        <TypeBadge type={first.type} />
        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-accent">Opening block</p>
          <p className="truncate text-sm font-semibold">{first.name}</p>
          <p className="truncate text-xs text-muted">{[m.kind, m.job].filter(Boolean).join(" · ") || "Block"}</p>
        </div>
      </section>

      {ai && pitch && (
        <section aria-label="Three openings" className="flex flex-col gap-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className="text-sm font-semibold">Three openings from your campaign</h4>
            <button type="button" onClick={ask} disabled={busy} aria-busy={busy} className="inline-flex min-h-9 items-center gap-1.5 rounded-md px-2 text-sm font-medium text-accent hover:bg-surface-2 disabled:opacity-60">
              <QuillIcon size={14} className={busy ? "animate-pulse" : ""} />
              {busy ? "Thinking…" : pitches.length ? "3 more" : "Pitch 3 openings"}
            </button>
          </div>
          {!pitches.length && !busy && !error && <p className="text-sm text-muted">Built from last time, your open threads, the spotlight PCs and this week&rsquo;s world turn.</p>}
          {busy && <p className="text-xs text-muted">Thinking… (about 15 seconds)</p>}
          {error && (
            <p role="alert" className="text-sm text-bad">
              {error}
            </p>
          )}
          {pitches.length > 0 && !busy && (
            <ol aria-label="Openings" className="flex flex-col gap-2">
              {pitches.map((p) => (
                <PitchCard key={p.title} p={p} ctx={ctx} chosen={v.title === p.title} onUse={() => onChange(p)} />
              ))}
            </ol>
          )}
        </section>
      )}

      <section aria-label="Your strong start" className="flex flex-col gap-3 rounded-lg border border-border p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 className="text-sm font-semibold">{v.title ? `Your strong start: ${v.title}` : "Your strong start"}</h4>
          <Tests plan={v} ctx={ctx} label="Strong start tests" />
        </div>
        {START_QUESTIONS.map((q, i) => (
          <StartQuestion key={q.key} n={i + 1} q={q} value={v[q.key]} onChange={(t) => onChange({ ...v, [q.key]: t })} ai={ai} suggest={suggest} known={known} title={v.title || first.name} />
        ))}
        <div className="flex flex-col gap-1">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm font-semibold">Read aloud</p>
            {ai && draft.wide}
          </div>
          {draft.list}
          <div onBlur={() => read !== readAloud && onReadAloud(read)}>
            <MentionTextarea value={read} onChange={setRead} index={searchIndex} worldId={worldId} label={`Read aloud, ${first.name}`} rows={4} placeholder="Up to 4 sentences, mid-action, ending on their choice." className="text-sm" />
          </div>
          <p className="text-xs text-muted">Saves on {first.name}, so Run shows it first.</p>
        </div>
      </section>
    </div>
  );
}

function StartQuestion({
  n,
  q,
  value,
  onChange,
  ai,
  suggest,
  known,
  title,
}: {
  n: number;
  q: (typeof START_QUESTIONS)[number];
  value: string;
  onChange: (t: string) => void;
  ai: AiCtx;
  suggest: typeof suggestFields;
  known: () => Record<string, string>;
  title: string;
}) {
  const [text, setText] = useState(value);
  const [was, setWas] = useState(value);
  if (was !== value) {
    setWas(value);
    setText(value);
  }
  const fill = useFieldAi({
    label: q.label,
    call: suggest,
    onPick: (t) => {
      setText(t);
      onChange(t);
    },
    input: () => ({
      worldId: ai?.worldId ?? "",
      campaignId: ai?.campaignId,
      kind: "Strong start: the opening minutes of tonight's session",
      name: title,
      summary: "",
      known: known(),
      ask: [{ key: q.key, label: q.label, hint: q.hint, secret: false, long: false }],
    }),
  });
  const id = `start-${q.key}`;
  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center justify-between gap-2">
        <label htmlFor={id} className="text-sm font-medium">
          {n}. {q.label}
        </label>
        {ai && fill.icon}
      </div>
      <input id={id} value={text} onChange={(e) => setText(e.target.value)} onBlur={() => text !== value && onChange(text)} placeholder={q.hint} className={inputCls} />
      {fill.list}
    </div>
  );
}
