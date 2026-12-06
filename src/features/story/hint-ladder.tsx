"use client";

import { useState } from "react";

/** Reveal hints one at a time at the table (T-03.10.02). */
export function HintLadder({ name, hints, solution, failForward }: { name: string; hints: string[]; solution?: string; failForward?: string }) {
  const [shown, setShown] = useState(0);
  const [answer, setAnswer] = useState(false);
  return (
    <div className="flex flex-col gap-2">
      <ol className="flex flex-col gap-1 text-sm">
        {hints.map((h, i) => (
          <li key={i} className="flex gap-2">
            <span className="w-14 shrink-0 text-xs font-semibold text-muted">Hint {i + 1}</span>
            {i < shown ? <span>{h}</span> : <span className="text-muted">hidden</span>}
          </li>
        ))}
      </ol>
      <div className="flex flex-wrap gap-2">
        {shown < hints.length && (
          <button type="button" onClick={() => setShown(shown + 1)} className="min-h-9 rounded border border-border px-3 text-xs hover:bg-surface-2" aria-label={`Reveal hint ${shown + 1} for ${name}`}>
            Reveal hint {shown + 1}
          </button>
        )}
        {shown > 0 && (
          <button type="button" onClick={() => setShown(0)} className="min-h-9 rounded border border-border px-3 text-xs text-muted hover:bg-surface-2">
            Reset
          </button>
        )}
        {solution && (
          <button type="button" onClick={() => setAnswer(!answer)} className="min-h-9 rounded border border-dm-only-line px-3 text-xs text-dm-only hover:bg-dm-only-soft">
            {answer ? "Hide answer" : "Show answer"}
          </button>
        )}
      </div>
      {answer && (
        <div className="flex flex-col gap-1 rounded-md border border-dm-only-line bg-dm-only-soft p-2 text-sm">
          <p>
            <span className="font-semibold">Solution:</span> {solution}
          </p>
          {failForward && (
            <p>
              <span className="font-semibold">If they fail:</span> {failForward}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
