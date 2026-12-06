"use client";

import { useState } from "react";
import { buttonQuiet } from "@/components/ui/styles";
import { ZERO_LABEL, zeroNeeds, type ZeroKind } from "@/features/ai/zero-suggest-kinds";
import type { ZeroOption, ZeroSuggestResult } from "@/features/ai/zero-suggest";

export type ZeroSuggest = (req: { kind: ZeroKind; draft?: { name: string; facts: string }; previous?: string[] }) => Promise<ZeroSuggestResult>;
/** The whole request, with what the table has made so far. */
export type ZeroAsk = (req: Parameters<ZeroSuggest>[0] & { fields: Record<string, string>; cast: { type: string; name: string; summary: string }[] }) => Promise<ZeroSuggestResult>;

/**
 * AI help for one session zero step (Carter's note #226): three options, each with one button
 * that puts it where it goes. Nothing saves until the DM saves or adds it.
 */
export function ZeroSuggestPanel({
  kind,
  fields,
  suggest,
  why,
  draft,
  useLabel,
  onUse,
}: {
  kind: ZeroKind;
  fields: Record<string, string>;
  suggest?: ZeroSuggest;
  why?: string;
  draft?: { name: string; facts: string };
  useLabel: string;
  onUse: (o: ZeroOption) => void;
}) {
  const [options, setOptions] = useState<ZeroOption[]>([]);
  const [used, setUsed] = useState<number[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  if (!suggest) return why ? <p className="text-xs text-muted">AI help: {why}</p> : null;
  const needs = zeroNeeds(kind, fields);
  const ask = async (more: boolean) => {
    setBusy(true);
    setError("");
    const res = await suggest({ kind, draft, ...(more ? { previous: options.map((o) => (o.title ? `${o.title}: ${o.text}` : o.text)) } : {}) }).catch(() => ({ ok: false as const, error: "Couldn't reach the AI. Try again." }));
    setBusy(false);
    if (!res.ok) return setError(res.error);
    setOptions(res.options);
    setUsed([]);
  };
  return (
    <section aria-label={`AI help: ${ZERO_LABEL[kind]}`} className="flex flex-col gap-2 rounded-lg border border-accent/40 bg-accent-soft/40 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-semibold">Need ideas?</p>
        <button type="button" className={buttonQuiet} disabled={busy || !!needs} onClick={() => ask(options.length > 0)}>
          {busy ? "Thinking…" : options.length ? "Suggest different ones" : `Suggest 3 ${ZERO_LABEL[kind]}`}
        </button>
      </div>
      {needs && <p className="text-xs text-muted">{needs}</p>}
      {error && (
        <p role="alert" className="text-xs text-bad">
          {error}
        </p>
      )}
      {options.length > 0 && (
        <ul className="flex flex-col gap-2">
          {options.map((o, i) => (
            <li key={i} className="flex flex-col gap-1.5 rounded-md border border-border bg-surface p-2.5 text-sm sm:flex-row sm:items-start sm:justify-between">
              <div className="min-w-0">
                {o.title && <p className="font-semibold">{o.title}</p>}
                <p className="whitespace-pre-line">{o.text}</p>
              </div>
              <button
                type="button"
                className={`${buttonQuiet} shrink-0 self-start`}
                disabled={used.includes(i)}
                onClick={() => {
                  onUse(o);
                  setUsed((u) => [...u, i]);
                }}
                aria-label={`${useLabel}: ${o.title || o.text.slice(0, 60)}`}
              >
                {used.includes(i) ? (useLabel === "Add to the list" ? "Added" : "Done") : useLabel}
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
