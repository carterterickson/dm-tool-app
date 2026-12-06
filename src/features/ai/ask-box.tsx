"use client";

import Link from "next/link";
import { useId, useState, useTransition, type ReactNode } from "react";
import { button, input } from "@/components/ui/styles";
import { askCampaign, type AskResult } from "./ask";

/** Turn "[E3]" markers in the answer into links to the cited note. */
export function withRefs(answer: string, cites: { ref: string; href: string; label: string }[]): ReactNode[] {
  const by = new Map(cites.map((c, i) => [c.ref, { ...c, n: i + 1 }]));
  return answer.replace(/\s+(\[[A-Z]\d+)/g, "$1").split(/(\[[A-Z]\d+(?:\s*,\s*[A-Z]\d+)*\])/g).map((part, i) => {
    const m = part.match(/^\[(.+)\]$/);
    if (!m) return part;
    const refs = m[1].split(/\s*,\s*/).map((r) => by.get(r)).filter((c): c is NonNullable<typeof c> => !!c);
    if (!refs.length) return null;
    return (
      <sup key={i} className="mx-0.5 font-mono text-xs">
        {refs.map((c) => (
          <Link key={c.ref} href={c.href} title={c.label} className="text-accent hover:underline">[{c.n}]</Link>
        ))}
      </sup>
    );
  });
}

/** Ask your campaign (F-06.07): a question box with a cited answer. Used in Remember, the cockpit and on its own page. */
export function AskBox({ campaignId, ready, why, compact }: { campaignId: string; ready: boolean; why?: string; compact?: boolean }) {
  const id = useId();
  const [q, setQ] = useState("");
  const [res, setRes] = useState<AskResult | null>(null);
  const [asked, setAsked] = useState("");
  const [pending, start] = useTransition();

  if (!ready) {
    return (
      <p className="text-sm text-muted">
        {why ?? "AI is off."} <Link href="/ai" className="text-accent underline">AI settings</Link>
      </p>
    );
  }

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const question = q.trim();
    if (question.length < 3) return;
    setAsked(question);
    start(async () => setRes(await askCampaign({ campaignId, question })));
  };

  return (
    <div className="flex flex-col gap-3" data-testid="ask-box">
      <form onSubmit={submit} className="flex flex-col gap-2 sm:flex-row">
        <label htmlFor={id} className="sr-only">Ask your campaign</label>
        <input
          id={id}
          value={q}
          onChange={(e) => setQ(e.target.value)}
          maxLength={500}
          placeholder={compact ? "Ask your notes…" : "What did the blacksmith say about the cult?"}
          className={input}
          enterKeyHint="search"
        />
        <button type="submit" className={button} disabled={pending || q.trim().length < 3}>
          {pending ? "Looking…" : "Ask"}
        </button>
      </form>
      <div aria-live="polite">
        {pending && <p className="text-sm text-muted">Reading your notes…</p>}
        {!pending && res && !res.ok && <p role="alert" className="text-sm text-bad">{res.error}</p>}
        {!pending && res?.ok && (
          <div className="flex flex-col gap-2 rounded-md border border-border bg-surface-2 p-3 text-sm">
            <p className="text-xs text-muted">“{asked}”</p>
            {!res.found && <p className="eyebrow">Not in your notes</p>}
            <p className="leading-relaxed">{withRefs(res.answer, res.citations)}</p>
            {res.citations.length > 0 && (
              <ol className="flex flex-col gap-1 border-t border-border pt-2 text-xs">
                {res.citations.map((c, i) => (
                  <li key={c.ref} className="flex gap-2">
                    <span className="font-mono text-muted">[{i + 1}]</span>
                    <span>
                      <Link href={c.href} className="font-medium text-accent hover:underline">{c.label}</Link>
                      {c.quote && <span className="text-muted"> · “{c.quote}”</span>}
                    </span>
                  </li>
                ))}
              </ol>
            )}
            <p className="text-xs text-muted">AI answer from {res.searched} matching notes · about ${res.cost.toFixed(3)}. Check the sources before you rely on it.</p>
          </div>
        )}
      </div>
    </div>
  );
}
