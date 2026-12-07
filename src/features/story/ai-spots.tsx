"use client";

import { useState, useTransition } from "react";
import { buttonQuiet } from "@/components/ui/styles";
import { suggestFields } from "@/features/ai/field-suggest";
import { splitOption } from "@/features/ai/setup-suggest-kinds";
import { QuillIcon } from "@/features/create/rollers";
import { fillPuzzle } from "./actions";
import { AiAdd } from "./ai-add";

// AI helpers for story boards that are server components (props here are plain data).

/** Clues for a conclusion that has fewer than three (three-clue rule). */
export function ClueAi({ worldId, campaignId, conclusion, clues }: { worldId: string; campaignId: string; conclusion: { id: string; name: string; summary: string }; clues: string[] }) {
  return (
    <AiAdd
      worldId={worldId}
      campaignId={campaignId}
      type="clue"
      label="Clue"
      cta="Suggest clues with AI"
      hint="One clue that points to this conclusion, written as: what the players find — where or from whom (a place or person already in the campaign, by name). Make each clue reachable a different way: one in a place, one from a person, one from an action the villain takes. Never repeat a clue already listed."
      context={() => ({
        kind: "Clue for a mystery conclusion (three-clue rule: every conclusion needs at least three clues the players could find)",
        name: conclusion.name,
        summary: conclusion.summary,
        known: (clues.length ? { "Clues already pointing here": clues.join("; ").slice(0, 2000) } : {}) as Record<string, string>,
      })}
      parse={(o) => {
        const [name, where = ""] = splitOption(o);
        return { name, fields: { conclusion: conclusion.id, where: where.slice(0, 300) } };
      }}
    />
  );
}

const PUZZLE_PARTS = [
  { key: "solution", label: "Solution", hint: "The answer and exactly what the players must say or do, in one or two sentences." },
  { key: "hint1", label: "Hint 1 (gentle)", hint: "A gentle nudge in one sentence: point at something in the room or the setup they may have overlooked." },
  { key: "hint2", label: "Hint 2 (clear)", hint: "A clear hint in one sentence: names the method without giving the answer." },
  { key: "hint3", label: "Hint 3 (nearly the answer)", hint: "One sentence that nearly gives it away, ideally from an NPC or the world rather than the DM." },
  { key: "fail_forward", label: "If they fail", hint: "Fail forward in two sentences: they still get through, but at a cost that matters in this campaign (time, a clock ticks, a faction notices, something lost)." },
] as const;

/** Hints, solution and fail-forward for a puzzle the DM wrote, filling only what's missing. */
export function PuzzleAi({ worldId, campaignId, puzzle }: { worldId: string; campaignId: string; puzzle: { id: string; name: string; summary: string; fields: Record<string, string> } }) {
  const missing = PUZZLE_PARTS.filter((x) => !puzzle.fields[x.key]?.trim());
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState("");
  const [busy, start] = useTransition();
  const [saving, startSave] = useTransition();
  if (!missing.length) return null;
  const ask = () => {
    setMsg("");
    start(async () => {
      const f = puzzle.fields;
      const r = await suggestFields({
        worldId,
        campaignId,
        kind: `Puzzle${f.kind ? ` (${f.kind})` : ""}`,
        name: puzzle.name,
        summary: puzzle.summary,
        known: Object.fromEntries(
          [
            ["What the players see", f.setup],
            ["Solution", f.solution],
            ["Hint 1", f.hint1],
            ["Hint 2", f.hint2],
            ["Hint 3", f.hint3],
            ["If they fail", f.fail_forward],
          ].filter(([, v]) => v?.trim()).map(([k, v]) => [k, String(v).slice(0, 2000)]),
        ),
        ask: missing.map((x) => ({ key: x.key, label: x.label, hint: `${x.hint} Hints climb from gentle to nearly the answer and all lead to the same solution.`, secret: true, long: x.key === "fail_forward" })),
        count: 1,
      }).catch(() => ({ ok: false as const, error: "Couldn't reach the AI. Try again." }));
      if (!r.ok) return setMsg(r.error);
      setDraft(Object.fromEntries(Object.entries(r.options).map(([k, v]) => [k, v[0] ?? ""])));
    });
  };
  const keep = () =>
    startSave(async () => {
      try {
        await fillPuzzle({ id: puzzle.id, values: draft });
        setDraft({});
        setMsg("Saved to the puzzle.");
      } catch {
        setMsg("Couldn't save. Try again.");
      }
    });
  const shown = missing.filter((x) => draft[x.key]);
  return (
    <div className="flex flex-col gap-2">
      <button type="button" onClick={ask} disabled={busy} aria-busy={busy} className="inline-flex min-h-9 items-center gap-1.5 self-start rounded-md px-2 text-sm font-medium text-accent hover:bg-surface-2 disabled:opacity-60">
        <QuillIcon size={14} className={busy ? "animate-pulse" : ""} />
        {busy ? "Thinking…" : shown.length ? "Try again" : `Write the missing ${missing.length === 1 ? missing[0].label.toLowerCase() : "hints and fail-forward"} with AI`}
      </button>
      {shown.length > 0 && (
        <div className="flex flex-col gap-1 rounded-md border border-dm-only-line bg-dm-only-soft p-2 text-sm">
          <dl className="grid gap-x-2 gap-y-1 sm:grid-cols-[8rem_1fr]">
            {shown.map((x) => (
              <div key={x.key} className="contents">
                <dt className="font-semibold">{x.label}</dt>
                <dd>{draft[x.key]}</dd>
              </div>
            ))}
          </dl>
          <button type="button" onClick={keep} disabled={saving} className={`${buttonQuiet} self-start`}>
            {saving ? "Saving…" : "Keep these"}
          </button>
        </div>
      )}
      {msg && (
        <p role="status" className="text-xs text-muted">
          {msg}
        </p>
      )}
    </div>
  );
}
