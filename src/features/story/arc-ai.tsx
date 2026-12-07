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
}) {
  const [saving, start] = useTransition();
  const [error, setError] = useState("");
  const ask = ASK[missing];
  const f = pc.fields;
  const t = f.arc_type && f.arc_type in ARC_TYPES ? ARC_TYPES[f.arc_type as ArcType] : null;
  const ai = useFieldAi({
    label: ask.label,
    cta: `Suggest ${missing === "obstacle" ? "an obstacle" : "a struggle"} with AI`,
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
      start(async () => {
        try {
          await setArcText({ id: pc.id, field: missing, value: text });
        } catch {
          setError("Couldn't save that. Try again.");
        }
      });
    },
  });
  return (
    <div className="flex basis-full flex-col gap-1">
      {saving ? <span className="text-xs text-muted">Saving…</span> : ai.wide}
      {ai.list}
      {error && (
        <p role="alert" className="text-xs text-bad">
          {error}
        </p>
      )}
    </div>
  );
}
