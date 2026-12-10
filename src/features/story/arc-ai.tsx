"use client";

import { useId, useState, useSyncExternalStore, useTransition } from "react";
import { createPortal } from "react-dom";
import { QuillIcon } from "@/features/create/rollers";
import { gist, hasMore } from "@/features/ai/gist";
import { AutoBox, PencilIcon, useFieldAi } from "@/features/ai/field-ai";
import type { SavedOption } from "@/features/ai/option-bank";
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
  const value = pc.fields[missing]?.trim() ?? "";
  const [saving, start] = useTransition();
  const [error, setError] = useState("");
  const ask = ASK[missing];
  const f = pc.fields;
  const t = f.arc_type && f.arc_type in ARC_TYPES ? ARC_TYPES[f.arc_type as ArcType] : null;
  const ai = useFieldAi({
    label: ask.label,
    cta: "Suggest with AI",
    ctaLabel: `Suggest ${missing === "obstacle" ? "an obstacle" : "a struggle"} for ${pc.name} with AI`,
    ...(preview ? { call: fakeArcOptions, saved: fakeSaved } : {}),
    // Review #500: every option stays so the DM can switch between them, and the one in the
    // sheet shows as in use. Options are saved per PC, field and arc type, so another
    // "seeking" obstacle for Wren starts from the ones made before.
    keepAll: true,
    current: value,
    input: () => ({
      worldId,
      campaignId,
      bank: `arc:${pc.id}:${missing}:${f.arc_type || "no type"}`,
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
  // Carter's pick on note #482 (tray): the button sits in the cell and the options open side by
  // side in a strip across the PC's whole row (the slot ArcsSheet puts under each row).
  const s = ai.state;
  const slot = useSyncExternalStore(noSub, () => document.getElementById(arcTraySlot(pc.id)), () => null);
  const showing = s.open && !s.busy && s.options.length > 0;
  const what = missing === "obstacle" ? "Obstacles" : "Struggles";
  const quiet = !!value;
  return (
    <div className="flex flex-col gap-1">
      {saving ? (
        <span className="text-xs text-muted">Saving…</span>
      ) : (
        <button
          type="button"
          onClick={showing ? s.close : s.ask}
          disabled={s.busy}
          aria-busy={s.busy}
          aria-label={showing || s.busy ? undefined : `${quiet ? "AI options for" : `Suggest ${missing === "obstacle" ? "an obstacle" : "a struggle"} for`} ${pc.name}${quiet ? `'s ${missing}` : " with AI"}`}
          aria-expanded={showing}
          className={`-ml-2 inline-flex min-h-9 items-center gap-1.5 self-start rounded-md px-2 font-medium hover:bg-surface-2 disabled:opacity-60 ${quiet ? "text-xs text-muted hover:text-accent" : "text-sm text-accent"}`}
        >
          <QuillIcon size={quiet ? 12 : 14} className={s.busy ? "animate-pulse" : ""} />
          {s.busy ? "Thinking…" : showing ? "Hide options" : quiet ? "Other options" : "Suggest with AI"}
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
              <span className="text-muted">Pick one to use it. You can switch any time.</span>
              <span className="ml-auto flex gap-3">
                <button type="button" onClick={s.askMore} className="min-h-9 font-medium text-accent hover:underline">
                  {s.fresh.length ? "Three more" : "Three new ones"}
                </button>
                <button type="button" onClick={s.close} className="min-h-9 text-muted hover:underline">
                  Close
                </button>
              </span>
            </div>
            {s.fresh.length > 0 && (
              <div className="grid gap-2 md:grid-cols-3">
                {s.fresh.map((o) => (
                  <TrayOption key={o} text={o} picked={s.isPicked(o)} onPick={(t) => s.pick(o, t)} />
                ))}
              </div>
            )}
            {s.before.length > 0 && <SavedGroup before={s.before} isPicked={s.isPicked} onPick={(o, t) => s.pick(o, t)} />}
          </div>,
          slot,
        )}
    </div>
  );
}

/** Options from earlier asks (review #500): the first three, then the rest on "Show all". */
function SavedGroup({ before, isPicked, onPick }: { before: string[]; isPicked: (o: string) => boolean; onPick: (o: string, t: string) => void }) {
  const [all, setAll] = useState(false);
  const shown = all ? before : before.slice(0, 3);
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-xs font-semibold text-muted">Saved from before ({before.length})</span>
      <div className="grid gap-2 md:grid-cols-3">
        {shown.map((o) => (
          <TrayOption key={o} text={o} picked={isPicked(o)} onPick={(t) => onPick(o, t)} />
        ))}
      </div>
      {before.length > shown.length && (
        <button type="button" onClick={() => setAll(true)} className="min-h-9 self-start text-xs font-medium text-accent hover:underline">
          Show all {before.length}
        </button>
      )}
    </div>
  );
}

const noSub = () => () => {};

/**
 * One option as a card: its one-line gist with "Read all" at the end of the sentence. The pick
 * button is stretched under the text so "Read all" and "Edit" can sit inline. Edit (review #500)
 * opens the text in a box; "Use this" saves what's in the box.
 */
function TrayOption({ text, picked, onPick }: { text: string; picked: boolean; onPick: (text: string) => void }) {
  const [all, setAll] = useState(false);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(text);
  const id = useId();
  const more = hasMore(text);
  const use = () => {
    const t = draft.trim();
    if (!t) return;
    onPick(t);
    setEditing(false);
  };
  if (editing)
    return (
      <div className="flex flex-col gap-1.5 rounded-md border border-accent bg-surface p-2" role="group" aria-label="Edit suggestion">
        <AutoBox value={draft} onChange={setDraft} label="Edit the suggestion" autoFocus onEnter={use} onEscape={() => setEditing(false)} />
        <span className="flex flex-wrap items-center gap-1">
          <button type="button" onClick={use} disabled={!draft.trim()} className="inline-flex min-h-9 items-center rounded-md bg-accent px-3 text-xs font-semibold text-accent-text hover:opacity-90 disabled:opacity-50">
            Use this
          </button>
          <button type="button" onClick={() => (setEditing(false), setDraft(text))} className="min-h-9 rounded-md px-2 text-xs font-medium text-muted hover:bg-surface-2">
            Cancel
          </button>
        </span>
      </div>
    );
  return (
    <div className={`relative flex flex-col gap-1 rounded-md border px-3 py-2 text-sm leading-snug text-text focus-within:border-accent hover:border-accent ${picked ? "border-accent bg-accent/5" : "border-border bg-surface"}`}>
      <button type="button" onClick={() => onPick(text)} aria-pressed={picked} aria-labelledby={id} className="absolute inset-0 rounded-md" />
      <span>
        {picked && <span className="mr-1.5 text-xs font-semibold text-accent">✓ In use</span>}
        <span id={id} className={all ? "whitespace-pre-line" : ""}>
          {more && !all ? gist(text) : text}
        </span>{" "}
        {more && (
          <button type="button" aria-expanded={all} onClick={() => setAll((v) => !v)} className="relative text-xs font-medium whitespace-nowrap text-accent hover:underline">
            {all ? "Less" : "Read all"}
          </button>
        )}
      </span>
      <button
        type="button"
        onClick={() => setEditing(true)}
        aria-describedby={id}
        title="Change it before you use it"
        className="relative -ml-1 inline-flex min-h-8 items-center gap-1 self-start rounded-md px-1 text-xs font-medium text-muted hover:bg-surface-2 hover:text-accent"
      >
        <PencilIcon /> Edit
      </button>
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

/** Dev preview: one option saved from an earlier ask. */
async function fakeSaved(input: { ask: { key: string }[] }): Promise<SavedOption[]> {
  return input.ask[0].key === "obstacle"
    ? [{ text: "The harbor master Ilse Varn has sealed the Gannet's logbook and will burn it before anyone reads the last page.", used: false }]
    : [];
}
