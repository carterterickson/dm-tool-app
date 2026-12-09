"use client";

import { useId, useState, useSyncExternalStore, useTransition } from "react";
import { createPortal } from "react-dom";
import { QuillIcon } from "@/features/create/rollers";
import { gist, hasMore } from "@/features/ai/gist";
import { useFieldAi } from "@/features/ai/field-ai";
import { setArcText } from "./actions";
import { ARC_TYPES, arcTraySlot, type ArcType } from "./arcs";

const ASK = {
  obstacle: {
    label: "External obstacle",
    hint: "Who or what in the world stands in their way, by name: a person, faction, place or force that pushes on this PC's goal and on their struggle. One or two sentences.",
  },
  struggle: {
    label: "Internal struggle",
    hint: "What inside the character makes the obstacle hard: a flaw, fear, guilt, grief, doubt or duty, in a short phrase the player would recognize.",
  },
} as const;

/** "Suggest with AI" for a PC's missing obstacle or struggle on the Character Arcs sheet. Picking one saves it. */
export function ArcAi({
  worldId,
  campaignId,
  pc,
  missing,
  preview = false,
}: {
  worldId: string;
  campaignId: string;
  pc: {
    id: string;
    name: string;
    summary: string;
    fields: Record<string, string>;
  };
  missing: "obstacle" | "struggle";
  /** Dev previews: canned options instead of the server, and no save. */
  preview?: boolean;
}) {
  const [saving, start] = useTransition();
  const [error, setError] = useState("");
  const ask = ASK[missing];
  const f = pc.fields;
  const t = f.arc_type && f.arc_type in ARC_TYPES ? ARC_TYPES[f.arc_type as ArcType] : null;
  const ai = useFieldAi({
    label: ask.label,
    cta: "Suggest with AI",
    ctaLabel: `Suggest ${missing === "obstacle" ? "an obstacle" : "a struggle"} for ${pc.name} with AI`,
    ...(preview ? { call: fakeArcOptions } : {}),
    input: () => ({
      worldId,
      campaignId,
      kind: "Player character's arc (from the GM's Handbook of Proactive Roleplaying: an external obstacle paired with an internal struggle)",
      name: pc.name,
      summary: pc.summary,
      known: Object.fromEntries(
        [
          ["Player", f.player],
          ["Goals", f.goals],
          ["Flaw and fears", f.fears],
          ["Ties", f.ties],
          ["Arc type", t ? `${f.arc_type}: ${t.about}` : ""],
          ["Arc question", f.arc_question],
          ["External obstacle", f.obstacle],
          ["Internal struggle", f.struggle],
          ["Backstory hooks", f.hooks],
          ["Player enjoys", f.enjoys],
        ]
          .filter(([, v]) => v?.trim())
          .map(([k, v]) => [k, String(v).slice(0, 2000)]),
      ),
      ask: [
        {
          key: missing,
          label: ask.label,
          hint: t && missing === "struggle" ? `${ask.hint} Struggles that fit a ${f.arc_type} arc: ${t.struggles.join(", ")}.` : ask.hint,
          secret: true,
          long: missing === "obstacle",
        },
      ],
    }),
    onPick: (text) => {
      setError("");
      if (preview) return;
      start(async () => {
        try {
          await setArcText({ id: pc.id, field: missing, value: text });
        } catch {
          setError("Couldn't save that. Try again.");
        }
      });
    },
  });
  // Carter's pick on note #482 (tray): the button sits in the empty cell and its three options open
  // side by side in a strip across the PC's whole row (the slot ArcsSheet puts under each row).
  const s = ai.state;
  const slot = useSyncExternalStore(noSub, () => document.getElementById(arcTraySlot(pc.id)), () => null);
  const showing = s.open && !s.busy && s.options.length > 0;
  const what = missing === "obstacle" ? "Obstacles" : "Struggles";
  return (
    <div className="flex flex-col gap-1">
      {saving ? (
        <span className="text-xs text-muted">Saving…</span>
      ) : (
        <button
          type="button"
          onClick={s.ask}
          disabled={s.busy}
          aria-busy={s.busy}
          aria-label={showing || s.busy ? undefined : `Suggest ${missing === "obstacle" ? "an obstacle" : "a struggle"} for ${pc.name} with AI`}
          aria-expanded={showing}
          className="-ml-2 inline-flex min-h-9 items-center gap-1.5 self-start rounded-md px-2 text-sm font-medium text-accent hover:bg-surface-2 disabled:opacity-60"
        >
          <QuillIcon size={14} className={s.busy ? "animate-pulse" : ""} />
          {s.busy ? "Thinking…" : showing ? "Showing below" : "Suggest with AI"}
        </button>
      )}
      {(s.error || error) && (
        <p role="alert" className="text-xs text-bad">
          {s.error || error}
        </p>
      )}
      {showing &&
        slot &&
        createPortal(
          <div role="group" aria-label={`AI suggestions: ${what.toLowerCase()} for ${pc.name}`} className="flex flex-col gap-2 rounded-md bg-surface-2 p-3">
            <div className="flex flex-wrap items-center gap-x-3 text-xs">
              <span className="font-semibold text-muted uppercase">
                {what} for {pc.name}
              </span>
              <span className="text-muted">Pick one to use it</span>
              <span className="ml-auto flex gap-3">
                <button type="button" onClick={s.ask} className="min-h-9 font-medium text-accent hover:underline">
                  Three more
                </button>
                <button type="button" onClick={s.close} className="min-h-9 text-muted hover:underline">
                  Close
                </button>
              </span>
            </div>
            <div className="grid gap-2 md:grid-cols-3">
              {s.options.map((o) => (
                <TrayOption key={o} text={o} onPick={() => s.pick(o)} />
              ))}
            </div>
          </div>,
          slot,
        )}
    </div>
  );
}

const noSub = () => () => {};

/**
 * One option as a card: its one-line gist with "Read all" at the end of the sentence. The pick
 * button is stretched under the text so "Read all" can sit inline; picking saves the whole text.
 */
function TrayOption({ text, onPick }: { text: string; onPick: () => void }) {
  const [all, setAll] = useState(false);
  const id = useId();
  const more = hasMore(text);
  return (
    <div className="relative rounded-md border border-border bg-surface px-3 py-2 text-sm leading-snug text-text focus-within:border-accent hover:border-accent">
      <button type="button" onClick={onPick} aria-labelledby={id} className="absolute inset-0 rounded-md" />
      <span id={id} className={all ? "whitespace-pre-line" : ""}>
        {more && !all ? gist(text) : text}
      </span>{" "}
      {more && (
        <button type="button" aria-expanded={all} onClick={() => setAll((v) => !v)} className="relative text-xs font-medium whitespace-nowrap text-accent hover:underline">
          {all ? "Less" : "Read all"}
        </button>
      )}
    </div>
  );
}

/** Canned options for the dev preview, long like the real ones. */
async function fakeArcOptions(input: { ask: { key: string }[] }) {
  await new Promise((r) => setTimeout(r, 200));
  const key = input.ask[0].key;
  const options =
    key === "obstacle"
      ? [
          "Captain Maren Holt of the Tide Guild holds the debt on her mother's house. She offers to forgive it if Seraphine maps the Drowned Stair for the guild, and she has already sent two crews who never came back.",
          "The Salt Choir wants the bell she carries. Its singers follow her through the Saltmarch at low tide, and every night they sing a little closer to the inn where the party sleeps.",
          "Her patron, the Grey Lady, has gone silent. Someone in Duskport is using her sigil to sign orders that send smugglers to the gallows.",
        ]
      : [
          "Guilt over the crew she left on the reef. She tells herself she had no choice.",
          "She doesn't trust anyone who is kind to her for free.",
          "Pride: asking for help feels like losing.",
        ];
  return { ok: true as const, options: { [key]: options } };
}
