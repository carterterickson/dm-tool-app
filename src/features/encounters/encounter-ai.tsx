"use client";

import { useState, useTransition } from "react";
import { buttonQuiet } from "@/components/ui/styles";
import { AutoBox } from "@/features/ai/field-ai";
import { suggestFields } from "@/features/ai/field-suggest";
import { QuillIcon } from "@/features/create/rollers";
import { appendEncounterNotes } from "./actions";
import type { FoeGroup } from "./encounter";
import { PLAN_ASK, hasPlan, planNotes, readPlan, type EncounterPlan } from "./encounter-plan";

/**
 * "Make it interesting" (prompt audit spot "encounter"): why the enemies are here, the ground, how
 * the fight opens, the twist and its round, when the enemies break and another way to win, laid out
 * in fight order so the DM can see how it will run (note #429). Tactics for groups without them fill
 * the builder (saved with Save); the plan is added to the encounter's DM notes on request.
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
  const [plan, setPlan] = useState<EncounterPlan | null>(null);
  // The plan as text in a box once the DM presses Edit (card #426: every AI suggestion is editable).
  const [draft, setDraft] = useState<string | null>(null);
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
          ...PLAN_ASK.map((a) => ({ ...a, secret: true, long: false })),
          ...empty.map(([g, i]) => ({ key: `t${i}`, label: `Tactics for ${g.name}`, hint: "Under 20 words: how they fight, who they target first, and when they flee or surrender.", secret: true, long: false })),
        ],
        count: 1,
      }).catch(() => ({ ok: false as const, error: "Couldn't reach the AI. Try again." }));
      if (!r.ok) return setMsg(r.error);
      const p = readPlan(r.options);
      setPlan(hasPlan(p) ? p : null);
      setDraft(null);
      if (!hasPlan(p)) setMsg("The AI came back empty. Try again.");
      const tactics: Record<number, string> = {};
      for (const [, i] of empty) if (r.options[`t${i}`]?.[0]) tactics[i] = r.options[`t${i}`][0].slice(0, 300);
      if (Object.keys(tactics).length) {
        onTactics(tactics);
        setMsg(`Filled tactics for ${Object.keys(tactics).length} group${Object.keys(tactics).length === 1 ? "" : "s"}. Press Save to keep them.`);
      }
    });
  };

  const keep = () => {
    if (!plan) return;
    const text = draft ?? planNotes(plan);
    if (!text.trim()) return;
    if (text.trim().length > 8000) return setMsg(`The notes are ${text.trim().length} characters; the most is 8,000. Shorten them with Edit before adding.`);
    if (preview) return setMsg(`Preview: would add these notes: ${text.trim()}`);
    startSave(async () => {
      try {
        await appendEncounterNotes({ campaignId, id: encounter.id, text });
        setPlan(null);
        setDraft(null);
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
        {busy ? "Thinking… (about 15 seconds)" : plan ? "Try another idea" : "Make it interesting with AI"}
      </button>
      {groups.length === 0 && <p className="text-xs text-muted">Add a monster first.</p>}
      {plan && (
        <div className="flex flex-col gap-3 rounded-md border border-dm-only-line bg-dm-only-soft p-3 text-sm">
          {draft === null ? (
            <>
              <p className="text-xs text-muted">Tap a step to mark where the fight is.</p>
              <PlanFlow key={planNotes(plan)} plan={plan} />
            </>
          ) : (
            <AutoBox value={draft} onChange={setDraft} label="Make it interesting: notes (you can edit them)" autoFocus />
          )}
          <span className="flex flex-wrap gap-2">
            <button type="button" onClick={keep} disabled={saving || (draft !== null && !draft.trim())} className={buttonQuiet}>
              {saving ? "Adding…" : "Add to the encounter's notes"}
            </button>
            <button type="button" onClick={() => setDraft(draft === null ? planNotes(plan) : null)} className="min-h-9 rounded-md px-2 text-sm text-muted hover:bg-surface-2 hover:text-accent">
              {draft === null ? "Edit before adding" : "Back to the steps (drops edits)"}
            </button>
          </span>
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

const label = "text-xs font-semibold tracking-wide text-dm-only uppercase";

function Ground({ plan }: { plan: EncounterPlan }) {
  return (
    <ul className="flex flex-col gap-1">
      {plan.terrain.map((t, i) => (
        <li key={i}>
          {t.name && <span className="font-medium">{t.name}: </span>}
          {t.effect}
        </li>
      ))}
    </ul>
  );
}

/** What the DM reads to the players for a step: what the characters can sense, nothing hidden. */
function Say({ text }: { text: string }) {
  if (!text) return null;
  return (
    <div className="mt-1.5 border-l-2 border-accent/50 pl-2.5">
      <span className="text-xs font-semibold text-accent">Read aloud</span>
      <p className="story italic">{text}</p>
    </div>
  );
}

/**
 * The fight top to bottom, one white block per step on a line (Carter's pick A, with B's white
 * blocks). Tapping a step marks it as where the fight is now; it turns green. The twist's dot is ringed.
 */
function PlanFlow({ plan }: { plan: EncounterPlan }) {
  const [now, setNow] = useState("");
  const steps = [
    { key: "why", when: "Why here", body: plan.why },
    { key: "ground", when: "The ground", body: plan.terrain.length ? <Ground plan={plan} /> : "", say: plan.say.ground },
    { key: "opening", when: "Round 1", body: plan.opening, say: plan.say.opening },
    { key: "twist", when: `Round ${plan.twist.round} · Twist`, body: plan.twist.text, say: plan.say.twist, hot: true },
    { key: "breaks", when: "When it breaks", body: plan.breaks, say: plan.say.breaks },
    { key: "win", when: "Other way to win", body: plan.win },
  ].filter((s) => s.body);
  return (
    <ol aria-label="How the fight runs" className="flex flex-col">
      {steps.map((s, i) => {
        const on = now === s.key;
        return (
          <li key={s.key} className="relative pb-2 pl-5 last:pb-0">
            <span aria-hidden className={`absolute top-3.5 left-0 size-2.5 rounded-full ${on ? "bg-accent" : "bg-dm-only"} ${s.hot ? "ring-2 ring-dm-only ring-offset-1 ring-offset-dm-only-soft" : ""}`} />
            {i < steps.length - 1 && <span aria-hidden className="absolute top-6 bottom-0 left-[4px] w-px bg-dm-only-line" />}
            <div className={`relative grid gap-x-3 rounded-md border px-3 py-2 sm:grid-cols-[8.5rem_1fr] ${on ? "border-accent bg-accent-soft" : "border-dm-only-line bg-surface hover:border-accent"}`}>
              <button
                type="button"
                aria-pressed={on}
                aria-label={`${s.when}: mark as where the fight is now`}
                title="Mark as where the fight is now"
                onClick={() => setNow(on ? "" : s.key)}
                className="absolute inset-0 rounded-md"
              />
              <span className={`${label} ${on ? "text-accent" : ""} pointer-events-none relative pt-0.5`}>{s.when}</span>
              <div className="pointer-events-none relative">
                {s.body}
                <Say text={s.say ?? ""} />
              </div>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
