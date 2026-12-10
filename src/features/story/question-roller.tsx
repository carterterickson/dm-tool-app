"use client";

import { useRef, useState } from "react";
import { leadingQuestion, LEADING_QUESTIONS, type ArcView } from "./arcs";

/**
 * A leading question aimed at the half of the arc that's still missing. Picked at random with no
 * dice shown, and no question comes back until every one that fits has been asked (review #500).
 */
export function QuestionRoller({ name, player, missing, hint }: { name: string; player?: string; missing: ArcView["missing"]; hint: string }) {
  const [q, setQ] = useState<string | null>(null);
  const asked = useRef<string[]>([]);
  const roll = () => {
    const pool = [...new Set(LEADING_QUESTIONS.map((_, i) => leadingQuestion(missing, i)))];
    let left = pool.filter((p) => !asked.current.includes(p));
    if (!left.length) {
      asked.current = q ? [q] : [];
      left = pool.filter((p) => p !== q);
    }
    const next = left[Math.floor(Math.random() * left.length)] ?? pool[0];
    asked.current.push(next);
    setQ(next);
  };
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className="text-xs text-muted">{hint}</span>
        <button type="button" onClick={roll} className="min-h-9 rounded-md border border-border px-2.5 text-xs font-medium hover:bg-surface-2">
          {q ? "Another question" : "Get a question"}
        </button>
      </div>
      {q && (
        <p role="status" aria-label={`Leading question for ${name}`} className="rounded-md bg-surface-2 px-2.5 py-1.5 text-sm">
          <span className="text-xs font-semibold text-muted">Ask {player || "the player"}:</span> {q}
        </p>
      )}
    </div>
  );
}
