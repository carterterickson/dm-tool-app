"use client";

import { useState, useTransition } from "react";
import { useFieldAi } from "@/features/ai/field-ai";
import { setArcText } from "./actions";
import { ARC_TYPES, type ArcType } from "./arcs";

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
  // Sits in the empty Obstacle or Struggle cell (note on #344), with its options right under it.
  return (
    <div className="flex flex-col gap-1">
      {saving ? <span className="text-xs text-muted">Saving…</span> : <span className="-ml-2 flex">{ai.wide}</span>}
      {ai.list}
      {error && (
        <p role="alert" className="text-xs text-bad">
          {error}
        </p>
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
