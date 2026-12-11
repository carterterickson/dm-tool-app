"use client";

import { useState } from "react";
import { useFieldAi } from "@/features/ai/field-ai";
import { suggestFields } from "@/features/ai/field-suggest";
import type { RehearseLine } from "./prep-rehearse-lines";

/**
 * Rehearse aloud (usage test pick, Dec 10): the lines tonight's blocks hold, large, ready to say,
 * with a tick for each one said and AI for an easier-to-say version.
 */
export function RehearseAloud({
  lines,
  onReplace,
  ai,
  suggest,
}: {
  lines: RehearseLine[];
  onReplace: (line: RehearseLine, next: string) => void;
  ai: { worldId: string; campaignId: string } | null;
  suggest?: typeof suggestFields;
}) {
  const [said, setSaid] = useState<Set<string>>(new Set());
  if (!lines.length)
    return <p className="text-sm text-muted">No lines to rehearse yet. Write read-alouds and NPC lines in Develop blocks, and they show here.</p>;
  return (
    <section aria-label="Lines to say out loud" className="flex flex-col gap-3">
      <p className="text-sm text-muted">
        Say each one out loud once. {said.size} of {lines.length} said.
      </p>
      <ol className="flex flex-col gap-3">
        {lines.map((l) => (
          <LineCard key={l.id} line={l} said={said.has(l.id)} onSaid={() => setSaid((s) => new Set(s).add(l.id))} onReplace={onReplace} ai={ai} suggest={suggest} />
        ))}
      </ol>
    </section>
  );
}

function LineCard({ line, said, onSaid, onReplace, ai, suggest }: { line: RehearseLine; said: boolean; onSaid: () => void; onReplace: (line: RehearseLine, next: string) => void; ai: { worldId: string; campaignId: string } | null; suggest?: typeof suggestFields }) {
  const fill = useFieldAi({
    label: "Easier to say",
    cta: "Make it easier to say",
    ctaLabel: `Make it easier to say: ${line.label}`,
    call: suggest,
    onPick: (t) => onReplace(line, t),
    input: () => ({
      worldId: ai?.worldId ?? "",
      campaignId: ai?.campaignId,
      kind: "Rehearse aloud",
      name: line.label,
      // Saved rewrites belong to this one line as written, never to a sibling line (Codex, PR #581).
      bank: `rehearse ${line.blockId} ${line.key} ${line.text.slice(0, 300)}`,
      summary: "",
      known: { Line: line.text },
      ask: [{ key: "spoken", label: "Easier to say aloud", hint: "Rewrite this line so it is easy to say out loud at the table: short sentences, plain words, the same facts and names, nothing new and no secrets.", secret: false, long: true }],
    }),
  });
  return (
    <li className={`flex flex-col gap-2 rounded-lg border p-3 ${said ? "border-accent bg-accent-soft" : "border-border bg-surface"}`}>
      <p className="text-xs font-semibold text-muted">{line.label}</p>
      <p className="font-display text-lg leading-relaxed text-pretty">{line.text}</p>
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" aria-pressed={said} onClick={onSaid} className={`inline-flex min-h-9 items-center rounded-md px-3 text-sm font-semibold ${said ? "bg-accent text-accent-text" : "border border-border hover:bg-surface-2"}`}>
          {said ? "Said ✓" : "I said it"}
        </button>
        {ai && fill.wide}
      </div>
      {fill.list}
    </li>
  );
}
