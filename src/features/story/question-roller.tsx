"use client";

import { useState } from "react";
import { leadingQuestion, type ArcView } from "./arcs";

/** Rolls a d20 for a leading question aimed at the half of the arc that's still missing. */
export function QuestionRoller({ name, missing }: { name: string; missing: ArcView["missing"] }) {
  const [q, setQ] = useState<{ roll: number; text: string } | null>(null);
  const roll = () => {
    const n = 1 + Math.floor(Math.random() * 20);
    setQ({ roll: n, text: leadingQuestion(missing, n) });
  };
  return (
    <div className="flex flex-col items-start gap-1">
      <button type="button" onClick={roll} className="min-h-9 rounded-md border border-border px-2 text-xs font-medium hover:bg-surface-2">
        {q ? "Roll again" : "Roll a question"}
      </button>
      {q && (
        <p role="status" aria-label={`Leading question for ${name}`} className="text-xs">
          <span className="font-mono text-muted">d20 {q.roll}:</span> {q.text}
        </p>
      )}
    </div>
  );
}
