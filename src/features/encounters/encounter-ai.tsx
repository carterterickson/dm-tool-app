"use client";

import { useState, useTransition } from "react";
import { buttonQuiet } from "@/components/ui/styles";
import { AutoBox } from "@/features/ai/field-ai";
import { suggestFields } from "@/features/ai/field-suggest";
import { QuillIcon } from "@/features/create/rollers";
import { appendEncounterNotes } from "./actions";
import type { FoeGroup } from "./encounter";

/**
 * "Make it interesting" (prompt audit spot "encounter"): terrain, why the enemies are here, a
 * mid-fight twist and a way to win without killing everyone, plus tactics for any group without them.
 * Tactics fill the builder (saved with Save); the notes are added to the encounter's DM notes on request.
 */
export function EncounterAi({
  worldId,
  campaignId,
  encounter,
  groups,
  partyText,
  onTactics,
  preview,
  call = suggestFields,
}: {
  worldId: string;
  campaignId: string;
  encounter: { id: string; name: string };
  groups: FoeGroup[];
  partyText: string;
  onTactics: (byIndex: Record<number, string>) => void;
  preview?: boolean;
  /** Stand-in for the server call (dev previews). */
  call?: typeof suggestFields;
}) {
  const [busy, start] = useTransition();
  const [saving, startSave] = useTransition();
  const [notes, setNotes] = useState("");
  // Whether the AI answered, kept apart from the text so clearing the box doesn't close it (review on #490).
  const [open, setOpen] = useState(false);
  const [msg, setMsg] = useState("");

  const ask = () => {
    setMsg("");
    const empty = groups.map((g, i) => [g, i] as const).filter(([g]) => !g.tactics.trim()).slice(0, 8);
    start(async () => {
      const r = await call({
        worldId,
        campaignId,
        kind: "Combat encounter",
        name: encounter.name,
        summary: "",
        known: {
          Monsters: groups.map((g) => `${g.count} × ${g.name}${g.cr != null ? ` (CR ${g.cr})` : ""}${g.round > 1 ? `, arrive round ${g.round}` : ""}${g.tactics ? `, tactics: ${g.tactics}` : ""}`).join("; ") || "none yet",
          Party: partyText,
        },
        ask: [
          {
            key: "interesting",
            label: "What makes this fight interesting",
            hint: "Four short labeled lines a DM can run from: Terrain: two features that change how people move or fight (cover, height, hazard). Why they're here: what the enemies want right now, tied to the campaign. Twist: what changes mid-fight (round 2 or 3). Another way to win: how the party can end it without killing everyone (bargain, rout, objective).",
            secret: true,
            long: true,
          },
          ...empty.map(([g, i]) => ({ key: `t${i}`, label: `Tactics for ${g.name}`, hint: "Under 20 words: how they fight, who they target first, and when they flee or surrender.", secret: true, long: false })),
        ],
        count: 1,
      }).catch(() => ({ ok: false as const, error: "Couldn't reach the AI. Try again." }));
      if (!r.ok) return setMsg(r.error);
      setNotes(r.options.interesting?.[0] ?? "");
      setOpen(true);
      const tactics: Record<number, string> = {};
      for (const [, i] of empty) if (r.options[`t${i}`]?.[0]) tactics[i] = r.options[`t${i}`][0].slice(0, 300);
      if (Object.keys(tactics).length) {
        onTactics(tactics);
        setMsg(`Filled tactics for ${Object.keys(tactics).length} group${Object.keys(tactics).length === 1 ? "" : "s"}. Press Save to keep them.`);
      }
    });
  };

  const keep = () => {
    if (preview) return setMsg(`Preview: would add these notes: ${notes.trim()}`);
    startSave(async () => {
      try {
        await appendEncounterNotes({ campaignId, id: encounter.id, text: notes });
        setNotes("");
        setOpen(false);
        setMsg("Added to the encounter's DM notes.");
      } catch {
        setMsg("Couldn't save the notes. Try again.");
      }
    });
  };

  return (
    <section className="flex flex-col gap-2" aria-label="Make it interesting">
      <button
        type="button"
        onClick={ask}
        disabled={busy || groups.length === 0}
        aria-busy={busy}
        className="inline-flex min-h-9 items-center gap-1.5 self-start rounded-md px-2 text-sm font-medium text-accent hover:bg-surface-2 disabled:opacity-60"
      >
        <QuillIcon size={14} className={busy ? "animate-pulse" : ""} />
        {busy ? "Thinking… (about 15 seconds)" : open ? "Try another idea" : "Make it interesting with AI"}
      </button>
      {groups.length === 0 && <p className="text-xs text-muted">Add a monster first.</p>}
      {open && (
        <div className="flex flex-col gap-2 rounded-md border border-dm-only-line bg-dm-only-soft p-3 text-sm">
          <AutoBox value={notes} onChange={setNotes} label="Make it interesting: notes (you can edit them)" />
          <button type="button" onClick={keep} disabled={saving || !notes.trim()} className={`${buttonQuiet} self-start`}>
            {saving ? "Adding…" : "Add to the encounter's notes"}
          </button>
        </div>
      )}
      {msg && (
        <p role="status" className="text-xs text-muted">
          {msg}
        </p>
      )}
    </section>
  );
}
