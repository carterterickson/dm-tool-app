"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { buttonQuiet } from "@/components/ui/styles";
import { AutoBox } from "@/features/ai/field-ai";
import { suggestFields, type FieldSuggestResult } from "@/features/ai/field-suggest";
import { splitOption } from "@/features/ai/setup-suggest-kinds";
import { QuillIcon } from "@/features/create/rollers";
import { fillPuzzle } from "./actions";
import { AiAdd } from "./ai-add";
import { parseConclusion } from "./ai-parse";

// AI helpers for story boards that are server components (props here are plain data).

/** Canned options for dev previews, shaped like the real ones; "Three more" cycles the sets. */
const asked = new Map<string, number>();
function fakeOptions(key: string, sets: string[][]) {
  return async (): Promise<FieldSuggestResult> => {
    await new Promise((r) => setTimeout(r, 400));
    const n = asked.get(key) ?? 0;
    asked.set(key, n + 1);
    return { ok: true, options: { [key]: sets[n % sets.length] } };
  };
}

const CANNED_CONCLUSIONS = [
  [
    "The lighthouse keeper is paid to let the light fail — Once the party knows, they can turn Orrin against the governor or catch the next payment changing hands.",
    "The wrecks are salvaged before dawn by the governor's own men — Proving it gives the harbour a reason to rise and puts the governor's guard on the hunt.",
    "Fenmoor's vault holds the drowned ships' cargo — Finding it turns the mystery into a heist and gives the party leverage over the whole council.",
  ],
  [
    "The storm-witch is a decoy the governor invented — Clearing her name wins the party a powerful ally on the cliffs.",
    "Someone on the council warns the governor of every inquiry — Unmasking the leak lets the party act before evidence vanishes.",
    "The iron in the bay comes from sunken war-chains, not shipwrecks — Knowing it points the party at the old naval yard and its secret.",
  ],
];
const CANNED_CLUES = [
  [
    "A ledger page of night payments to the keeper — Lanternrock, under the oil cans",
    "Orrin's daughter heard the lamp go out on purpose — Fishwife Hesk, at the market",
    "Guards row out at low tide with empty crates — seen from the Fenmoor sea stairs",
  ],
];

/**
 * Campaign-fitting conclusions the players could have to figure out (card #426): three options from
 * the campaign; each one picked is added as a new open conclusion with why it matters as its summary.
 */
export function ConclusionAi({ worldId, campaignId, conclusions, threads, preview = false }: { worldId: string; campaignId: string; conclusions: string[]; threads: string[]; preview?: boolean }) {
  return (
    <AiAdd
      worldId={worldId}
      campaignId={campaignId}
      type="conclusion"
      label="Conclusion"
      cta="Suggest conclusions with AI"
      hint="One conclusion the players must figure out, written as: the truth as a short plain statement (under 12 words, e.g. 'The keeper is paid to let the light fail') — why it matters: what the players can do once they know it, in one sentence. Build it from the campaign's open threads, villains, fronts and secrets, using names already in the campaign. Make the three options different kinds of truth (who did it, why or how, what is really going on). Never repeat a conclusion already listed."
      context={() => ({
        kind: "Mystery conclusion (a truth the players must figure out; the DM will then plant at least three clues for it)",
        known: Object.fromEntries(
          [
            ["Conclusions already in the campaign", conclusions.join("; ")],
            ["Open threads", threads.join("; ")],
          ]
            .filter(([, v]) => v)
            .map(([k, v]) => [k, v.slice(0, 2000)]),
        ),
      })}
      parse={(o) => parseConclusion(o)}
      preview={preview}
      {...(preview ? { call: fakeOptions("conclusion", CANNED_CONCLUSIONS) } : {})}
    />
  );
}

/** Clues for a conclusion that has fewer than three (three-clue rule). */
export function ClueAi({ worldId, campaignId, conclusion, clues, preview = false }: { worldId: string; campaignId: string; conclusion: { id: string; name: string; summary: string }; clues: string[]; preview?: boolean }) {
  return (
    <AiAdd
      worldId={worldId}
      campaignId={campaignId}
      preview={preview}
      {...(preview ? { call: fakeOptions("clue", CANNED_CLUES) } : {})}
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
export function PuzzleAi({ worldId, campaignId, puzzle, call = suggestFields, preview = false }: { worldId: string; campaignId: string; puzzle: { id: string; name: string; summary: string; fields: Record<string, string> }; call?: typeof suggestFields; preview?: boolean }) {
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
      const r = await call({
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
  const keep = () => {
    if (preview) return setMsg(`Preview: would save ${Object.values(draft).map((v) => v.trim()).join(" / ")}`);
    startSave(async () => {
      try {
        await fillPuzzle({ id: puzzle.id, values: Object.fromEntries(Object.entries(draft).map(([k, v]) => [k, v.trim()])) });
        setDraft({});
        setMsg("Saved to the puzzle.");
      } catch {
        setMsg("Couldn't save. Try again.");
      }
    });
  };
  const shown = missing.filter((x) => draft[x.key] !== undefined);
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
                <dt className="pt-1.5 font-semibold">{x.label}</dt>
                <dd>
                  <AutoBox value={draft[x.key]} onChange={(v) => setDraft((d) => ({ ...d, [x.key]: v }))} label={x.label} />
                </dd>
              </div>
            ))}
          </dl>
          <p className="text-xs text-muted">Change anything first. Keep saves what&rsquo;s in the boxes.</p>
          <button type="button" onClick={keep} disabled={saving} className={`${buttonQuiet} self-start`}>
            {saving ? "Saving…" : "Keep these"}
          </button>
        </div>
      )}
      {msg && (
        <p role="status" className="text-xs text-muted">
          {msg}
          {msg.startsWith("Saved") && (
            <>
              {" "}
              <Link href={`/w/${worldId}/lore/${puzzle.id}/edit`} className="font-medium text-accent hover:underline">
                Edit
              </Link>
            </>
          )}
        </p>
      )}
    </div>
  );
}

const CANNED_BEATS = [
  [
    "The keeper's daughter asks for help — When the party next visits the harbour",
    "A wreck washes up with Fenmoor's seal on the cargo — At dawn after a storm",
    "The villain offers the party a deal — If the party takes something the villain needs",
  ],
];

/** Next beat for a story arc (pick B, card #568): three options from the arc and the campaign. */
export function BeatAi({ worldId, campaignId, arc, beats, order, preview = false }: { worldId: string; campaignId: string; arc: { id: string; name: string; question: string; stakes: string }; beats: string[]; order: number; preview?: boolean }) {
  return (
    <AiAdd
      worldId={worldId}
      campaignId={campaignId}
      preview={preview}
      {...(preview ? { call: fakeOptions("beat", CANNED_BEATS) } : {})}
      type="beat"
      label="Beat"
      cta="Suggest a next beat"
      hint="One beat that could happen next in this arc, written as: what could happen, in under 12 words — when it happens (a trigger the party causes or a time). A beat is a situation, not a script: the party decides how it goes. Build on the beats already in the arc and use names already in the campaign. Make the three options different: one the villain causes, one a person asks for, one the party stumbles into. Never repeat a beat already listed."
      context={() => ({
        kind: "Beat in a story arc (something that could happen next, not a script)",
        name: arc.name,
        summary: [arc.question, arc.stakes].filter(Boolean).join(" Stakes: "),
        known: (beats.length ? { "Beats already in this arc, in order": beats.join("; ").slice(0, 2000) } : {}) as Record<string, string>,
      })}
      parse={(o) => {
        const [name, trigger = ""] = splitOption(o);
        return { name, fields: { arc: arc.id, order: String(order), trigger: trigger.slice(0, 200) } };
      }}
    />
  );
}
