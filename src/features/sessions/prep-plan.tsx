"use client";

import type { BlockIdeaApi } from "./prep-add-block";
import { useState, useTransition } from "react";
import type { PrepBlock } from "@/features/blocks/catalog";
import { TypeBadge } from "@/features/blocks/blocks-shelf";
import { useFieldAi } from "@/features/ai/field-ai";
import { suggestFields } from "@/features/ai/field-suggest";
import type { StartPitchInput, StartPitchResult } from "./start-ai";
import { QuillIcon } from "@/features/create/rollers";
import { applyWorldTurn } from "@/features/story/actions";
import { heatVar } from "@/features/story/clock-card";
import { clockSlices } from "@/features/story/living";
import { input, select } from "@/components/ui/styles";
import {
  SPOTLIGHT_KINDS,
  stepsFor,
  suggestSpotlight,
  turnEvents,
  waitedText,
  type PlanContext,
  type SpotlightPc,
  type SpotPick,
  type Tracked,
  type TurnPlan,
} from "./plan";

const panel = "rounded-lg border border-border";
export type AiCtx = { worldId: string; campaignId: string } | null;

/** What the PCs, World turn and Plan tonight steps need from the server. */
export type PlanData = {
  pcs: SpotlightPc[];
  tracked: Tracked[];
  attach: { id: string; name: string; group: string }[];
  ctx: PlanContext;
  /** AI help; null when AI is off. */
  ai: AiCtx;
  /** Where Apply writes the world turn (and the session it marks applied); null on dev previews. */
  world: (NonNullable<AiCtx> & { sessionId?: string }) | null;
  preview?: boolean;
  /** Dev previews: stand-ins for the Strong start and Develop AI calls. */
  fake?: { suggest: typeof suggestFields; pitch: (i: StartPitchInput) => Promise<StartPitchResult>; blockIdeas?: BlockIdeaApi };
};

// The PCs (pick C: "Who gets the spotlight?") --------------------------------------------

/**
 * Pick 1 or 2 PCs first; the app suggests who has waited longest. Only the picked ones open:
 * their goals, the kind of moment, what happens (with AI ideas) and the block it goes in.
 */
export function SpotlightPicker({
  pcs,
  value,
  onChange,
  tonight,
  ai,
  suggest,
  saveIdea,
}: {
  pcs: SpotlightPc[];
  value: SpotPick[];
  onChange: (v: SpotPick[]) => void;
  tonight: PrepBlock[];
  ai: AiCtx;
  /** Stand-in for the AI call (dev previews). */
  suggest?: typeof suggestFields;
  /** "Save for later": keeps an idea in the Inbox. */
  saveIdea?: (text: string) => Promise<void>;
}) {
  const suggested = new Set(suggestSpotlight(pcs));
  const picked = new Map(value.map((v) => [v.pc, v]));
  const toggle = (id: string) => onChange(picked.has(id) ? value.filter((v) => v.pc !== id) : [...value, { pc: id, kind: "obstacle", text: "" }]);
  const set = (id: string, patch: Partial<SpotPick>) => onChange(value.map((v) => (v.pc === id ? { ...v, ...patch } : v)));
  if (!pcs.length) return <p className="text-sm text-muted">No PCs in this campaign yet. Add them under Story → Characters.</p>;
  return (
    <div className="flex flex-col gap-4">
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 text-sm font-semibold">Who gets the spotlight tonight?</legend>
        <p className="-mt-1 text-xs text-muted">Pick one or two. Marked ones have waited longest.</p>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-[repeat(auto-fill,minmax(9.5rem,1fr))]">
          {pcs.map((p) => {
            const on = picked.has(p.id);
            return (
              <button
                key={p.id}
                type="button"
                aria-pressed={on}
                onClick={() => toggle(p.id)}
                className={`flex min-h-16 flex-col items-start gap-0.5 rounded-lg border px-3 py-2 text-left ${on ? "border-accent bg-accent/10" : "border-border bg-surface hover:bg-surface-2"}`}
              >
                <span className="flex w-full items-baseline gap-1">
                  <span className="truncate font-semibold text-pc">{p.name}</span>
                  {on && (
                    <span aria-hidden="true" className="ml-auto text-accent">
                      ✓
                    </span>
                  )}
                </span>
                <span className="text-xs text-muted">Last spotlight: {waitedText(p.waited)}</span>
                {suggested.has(p.id) && !on && <span className="text-[11px] font-semibold text-accent">Waited longest</span>}
              </button>
            );
          })}
        </div>
      </fieldset>
      {value.map((v) => {
        const p = pcs.find((x) => x.id === v.pc);
        if (!p) return null;
        return <SpotCard key={p.id} pc={p} v={v} onSet={(patch) => set(p.id, patch)} tonight={tonight} ai={ai} suggest={suggest} saveIdea={saveIdea} />;
      })}
    </div>
  );
}

function SpotCard({
  pc,
  v,
  onSet,
  tonight,
  ai,
  suggest,
  saveIdea,
}: {
  pc: SpotlightPc;
  v: SpotPick;
  onSet: (p: Partial<SpotPick>) => void;
  tonight: PrepBlock[];
  ai: AiCtx;
  suggest?: typeof suggestFields;
  saveIdea?: (text: string) => Promise<void>;
}) {
  const kind = SPOTLIGHT_KINDS.find((k) => k.key === v.kind) ?? SPOTLIGHT_KINDS[0];
  // Note #401: the AI button sits beside the question, ideas stay listed after a pick, and any idea can be saved for later.
  const ideas = useFieldAi({
    label: kind.label,
    cta: "3 ideas",
    ctaLabel: `3 ideas for ${pc.name}`,
    keepAll: true,
    call: suggest,
    onSave: saveIdea && ((t) => saveIdea(`Spotlight idea for ${pc.name} (${kind.label}): ${t}`)),
    onPick: (t) => onSet({ text: t }),
    input: () => ({
      worldId: ai!.worldId,
      campaignId: ai!.campaignId,
      kind: "Spotlight moment for one player character, in tonight's session",
      name: pc.name,
      summary: "",
      known: {
        ...(pc.goals.short ? { "Short-term goal": pc.goals.short } : {}),
        ...(pc.goals.mid ? { "Mid-term goal": pc.goals.mid } : {}),
        ...(pc.goals.long ? { "Long-term goal": pc.goals.long } : {}),
        "Kind of moment": kind.label,
        ...(tonight.length ? { "Tonight's blocks": tonight.map((b) => b.name).join("; ") } : {}),
        ...(v.text ? { "DM's idea so far": v.text } : {}),
      },
      ask: [{ key: "moment", label: kind.label, hint: `${kind.ask} One or two sentences, concrete enough to run, tied to this PC's goals and the campaign. Say where it can happen tonight.`, secret: false, long: true }],
    }),
  });
  const goals = [
    ["Short", pc.goals.short],
    ["Mid", pc.goals.mid],
    ["Long", pc.goals.long],
  ].filter((g): g is [string, string] => !!g[1]?.trim());
  return (
    <section aria-label={`Spotlight: ${pc.name}`} className={`${panel} flex flex-col gap-3 p-3`}>
      <div className="flex flex-wrap items-baseline gap-x-2">
        <h4 className="font-semibold text-pc">{pc.name}</h4>
        {pc.player && <span className="text-xs text-muted">{pc.player}</span>}
      </div>
      {goals.length > 0 ? (
        <dl className="grid grid-cols-[3.5rem_minmax(0,1fr)] gap-x-2 gap-y-0.5 text-sm">
          {goals.map(([k, g]) => (
            <div key={k} className="contents">
              <dt className="text-xs text-muted">{k} goal</dt>
              <dd className="min-w-0">{g.replace(/@\[([^\]]+)\]\([^)]+\)/g, "$1")}</dd>
            </div>
          ))}
        </dl>
      ) : (
        <p className="text-xs text-muted">No goals on their page yet.</p>
      )}
      <label className="flex flex-col gap-1 text-sm font-medium">
        Kind of moment
        <select value={v.kind} onChange={(e) => onSet({ kind: e.target.value })} className={select}>
          {SPOTLIGHT_KINDS.map((k) => (
            <option key={k.key} value={k.key}>
              {k.label}
            </option>
          ))}
        </select>
      </label>
      <div className="flex flex-col gap-1">
        <div className="flex flex-wrap items-center justify-between gap-x-2">
          <label htmlFor={`spot-${pc.id}`} className="text-sm font-medium">
            {kind.ask}
          </label>
          {ai && ideas.wide}
        </div>
        <textarea id={`spot-${pc.id}`} value={v.text} onChange={(e) => onSet({ text: e.target.value })} rows={2} maxLength={2000} aria-label={`${pc.name}: what happens`} className={`${input} py-2`} />
      </div>
      {ai && ideas.list}
      <label className="flex flex-col gap-1 text-sm font-medium">
        Put it in
        <select value={v.block ?? ""} onChange={(e) => onSet({ block: e.target.value || undefined })} className={select}>
          <option value="">{tonight.length ? "Not placed yet" : "Pick tonight's blocks first"}</option>
          {tonight.map((b) => (
            <option key={b.id} value={b.id}>
              {b.name}
            </option>
          ))}
        </select>
      </label>
    </section>
  );
}

// World turn (pick A: "Advance list") -------------------------------------------------------

const STEP_LABEL = (t: Tracked, n: number) => (n === 0 ? "Stays" : t.kind === "clock" ? `+${n}` : t.kind === "front" ? "Next sign" : "Moves");

/**
 * Everything the world tracks in one list (faction clocks, fronts, NPC agendas) with Stays / +1 / +2.
 * AI marks what most likely moved and why. Nothing changes in the world until Apply.
 */
export function WorldTurnList({
  tracked,
  value,
  onChange,
  attach,
  ai,
  world,
  preview,
}: {
  tracked: Tracked[];
  value?: TurnPlan;
  onChange: (v: TurnPlan) => void;
  /** Things news can be attached to: factions, NPCs, PCs, places, blocks. */
  attach: { id: string; name: string; group: string }[];
  ai: AiCtx;
  world: PlanData["world"];
  preview?: boolean;
}) {
  const plan: TurnPlan = value ?? { moves: {}, news: [] };
  const locked = !!plan.applied;
  const [why, setWhy] = useState<Record<string, string>>({});
  const [note, setNote] = useState("");
  const [thinking, startAi] = useTransition();
  const [applying, startApply] = useTransition();
  const [newText, setNewText] = useState("");
  const [newSource, setNewSource] = useState("");
  const setMove = (id: string, n: number) => onChange({ ...plan, moves: { ...plan.moves, [id]: n } });
  const moved = tracked.filter((t) => (plan.moves[t.id] ?? 0) > 0).length + plan.news.length;

  const suggest = () => {
    if (!ai) return;
    setNote("");
    startAi(async () => {
      const list = tracked.slice(0, 12);
      const r = await suggestFields({
        worldId: ai.worldId,
        campaignId: ai.campaignId,
        kind: "World turn between sessions: what moved offscreen since last session",
        name: "This week's world turn",
        summary: "",
        known: {},
        ask: list.map((t) => ({
          key: t.id,
          label: `${t.name}: ${t.label}`,
          hint: `Start with exactly one of: "stays", "+1"${t.kind === "clock" ? ', "+2"' : ""}. Then " - " and the reason in under 15 words, from what happened last session and what ${t.name} wants. Most things stay; move only what clearly would.`,
          secret: false,
          long: false,
        })),
        count: 1,
      }).catch(() => ({ ok: false as const, error: "Couldn't reach the AI. Try again." }));
      if (!r.ok) return setNote(r.error);
      const nextWhy: Record<string, string> = {};
      const moves = { ...plan.moves };
      for (const t of list) {
        const a = r.options[t.id]?.[0] ?? "";
        const m = a.match(/^\s*"?(stays|\+?([12]))"?\s*[-–—:]?\s*(.*)$/i);
        if (!m) continue;
        const n = m[2] ? Math.min(Number(m[2]), Math.max(...stepsFor(t))) : 0;
        moves[t.id] = n;
        if (m[3]) nextWhy[t.id] = m[3];
      }
      setWhy(nextWhy);
      onChange({ ...plan, moves });
    });
  };

  const apply = () => {
    const events = turnEvents(tracked, plan);
    if (!events.length) return;
    if (preview) return onChange({ ...plan, applied: 1 });
    if (!world) return;
    startApply(async () => {
      const r = await applyWorldTurn({ worldId: world.worldId, campaignId: world.campaignId, when: "", events, ...(world.sessionId ? { session: { id: world.sessionId, plan } } : {}) });
      onChange({ ...plan, applied: r.turn });
    });
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        {ai && !locked && tracked.length > 0 && (
          <button type="button" onClick={suggest} disabled={thinking} aria-busy={thinking} className="inline-flex min-h-9 items-center gap-1.5 rounded-md px-2 text-sm font-medium text-accent hover:bg-surface-2 disabled:opacity-60">
            <QuillIcon size={14} className={thinking ? "animate-pulse" : ""} />
            {thinking ? "Thinking… (about 15 seconds)" : "Suggest moves"}
          </button>
        )}
        <span className="ml-auto text-xs text-muted">
          {tracked.length} {tracked.length === 1 ? "thing" : "things"} tracked
        </span>
      </div>
      {tracked.some((t) => t.kind !== "npc") && !locked && (
        <p className="text-xs text-muted">Each slice of a clock is one step. +1 fills one slice, +2 fills two. Next sign fills a threat&rsquo;s next slice, and that warning sign happens. Light slices show the move before you apply it.</p>
      )}
      {note && (
        <p role="alert" className="text-sm text-bad">
          {note}
        </p>
      )}
      {tracked.length === 0 ? (
        <p className="text-sm text-muted">Nothing tracked yet. Factions with goal clocks, threats and NPCs with agendas show here.</p>
      ) : (
        <ul aria-label="Tracked in your world" className={`${panel} flex flex-col divide-y divide-border`}>
          {tracked.map((t) => {
            const cur = plan.moves[t.id] ?? 0;
            return (
              <li key={t.id} className="flex flex-col gap-1 px-3 py-2">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                  <TurnClock filled={t.filled} add={locked ? 0 : cur} segments={t.segments} show={t.kind !== "npc"} label={t.name} />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold">{t.name}</p>
                    <p className="text-xs text-muted">
                      {t.label}
                      {t.kind !== "npc" && (
                        <>
                          {` · ${t.filled}/${t.segments}`}
                          {cur > 0 && !locked && <span className="font-semibold text-accent">{` → ${Math.min(t.segments, t.filled + cur)}/${t.segments}`}</span>}
                        </>
                      )}
                    </p>
                  </div>
                  <span role="group" aria-label={`${t.name}: how far it moves`} className="inline-flex shrink-0 overflow-hidden rounded-md border border-border">
                    {stepsFor(t).map((n) => (
                      <button
                        key={n}
                        type="button"
                        disabled={locked}
                        aria-pressed={cur === n}
                        onClick={() => setMove(t.id, n)}
                        title={stepTitle(t, n)}
                        className={`min-h-9 px-2.5 text-sm ${cur === n ? "bg-accent font-semibold text-accent-text" : "bg-surface hover:bg-surface-2"} disabled:opacity-70`}
                      >
                        {STEP_LABEL(t, n)}
                      </button>
                    ))}
                  </span>
                </div>
                {why[t.id] && (
                  <p className="flex items-center gap-1 text-xs text-accent">
                    <QuillIcon size={12} /> {why[t.id]}
                  </p>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {plan.news.length > 0 && (
        <ul aria-label="New this week" className="flex flex-col gap-1 text-sm">
          {plan.news.map((n, i) => (
            <li key={i} className="flex items-start gap-2">
              <span className="min-w-0 flex-1">
                {n.text}
                {n.source && <span className="text-muted"> · {attach.find((a) => a.id === n.source)?.name}</span>}
              </span>
              {!locked && (
                <button type="button" aria-label={`Remove: ${n.text.slice(0, 40)}`} onClick={() => onChange({ ...plan, news: plan.news.filter((_, j) => j !== i) })} className="px-1 text-muted hover:text-text">
                  ✕
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      {!locked && (
        <details className={`${panel} px-3 py-2`}>
          <summary className="cursor-pointer text-sm font-medium text-accent">＋ Something new happened…</summary>
          <form
            className="mt-2 grid gap-2 sm:grid-cols-[minmax(0,1fr)_12rem_auto]"
            onSubmit={(e) => {
              e.preventDefault();
              if (!newText.trim()) return;
              onChange({ ...plan, news: [...plan.news, { text: newText.trim().slice(0, 200), ...(newSource ? { source: newSource } : {}) }] });
              setNewText("");
              setNewSource("");
            }}
          >
            <input value={newText} onChange={(e) => setNewText(e.target.value)} maxLength={200} placeholder="The harbor chain is sold to the Guild" aria-label="What happened" className={input} />
            <select value={newSource} onChange={(e) => setNewSource(e.target.value)} aria-label="It's about" className={select}>
              <option value="">About… (optional)</option>
              {[...new Set(attach.map((a) => a.group))].map((g) => (
                <optgroup key={g} label={g}>
                  {attach
                    .filter((a) => a.group === g)
                    .map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name}
                      </option>
                    ))}
                </optgroup>
              ))}
            </select>
            <button className="min-h-9 rounded-md border border-border px-3 text-sm font-medium hover:bg-surface-2">Add</button>
          </form>
        </details>
      )}
      <div className="flex flex-wrap items-center gap-2">
        {locked ? (
          <p role="status" className="text-sm text-good">
            ✓ Applied{preview ? " (preview)" : ` as world turn ${plan.applied}`}. Clocks and threats moved; events are in the World log.
          </p>
        ) : (
          <>
            <button
              type="button"
              disabled={!moved || applying}
              onClick={apply}
              className="min-h-9 rounded-md border border-accent px-3 text-sm font-semibold text-accent hover:bg-accent/10 disabled:border-border disabled:text-muted"
            >
              {applying ? "Applying…" : moved ? `Apply ${moved} ${moved === 1 ? "change" : "changes"} to the world` : "Nothing moves yet"}
            </button>
            <span className="text-xs text-muted">Nothing changes in your world until you apply.</span>
          </>
        )}
      </div>
    </div>
  );
}

/** A clock with every slice drawn (note #455): filled slices solid, this turn's move light, the rest empty. */
function TurnClock({ filled, add, segments, show, label }: { filled: number; add: number; segments: number; show: boolean; label: string }) {
  if (!show) return <span aria-hidden="true" className="grid size-9 shrink-0 place-items-center rounded-full bg-surface-2 text-xs text-muted">NPC</span>;
  const n = Math.max(1, segments);
  const to = Math.min(n, filled + add);
  return (
    <svg viewBox="-1 -1 42 42" width={36} height={36} role="img" aria-label={`${label}: ${filled} of ${n}${to > filled ? `, moving to ${to}` : ""}`} className="shrink-0">
      {clockSlices(n, 20).map((d, i) => (
        <path
          key={i}
          d={d}
          strokeWidth={1.25}
          className={i < filled ? "stroke-surface" : i < to ? "stroke-accent" : "fill-surface-2 stroke-border"}
          style={i < filled ? { fill: heatVar(filled, n) } : i < to ? { fill: "color-mix(in oklab, var(--color-accent) 35%, transparent)" } : undefined}
        />
      ))}
    </svg>
  );
}

const stepTitle = (t: Tracked, n: number) =>
  n === 0 ? "Nothing moves" : t.kind === "clock" ? `Fills ${n} slice${n > 1 ? "s" : ""}: ${t.filled}/${t.segments} → ${t.filled + n}/${t.segments}` : t.kind === "front" ? `Fills the next slice (${t.filled + 1}/${t.segments}): ${t.label.replace(/^Portent:\s*/, "")}` : "They take their next agenda step";

/** A recommended block for a slot, with its reasons and Add. */
export function IdeaRow({ b, why, minutes, onAdd }: { b: PrepBlock; why: string[]; minutes: number; onAdd: () => void }) {
  return (
    <div className="flex items-center gap-3 px-3 py-2">
      <TypeBadge type={b.type} />
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold">{b.name}</p>
        <p className="truncate text-xs text-muted">
          {why.join(" · ")} · ~{minutes} m
        </p>
      </div>
      <button type="button" onClick={onAdd} aria-label={`Add ${b.name} to this slot`} className="min-h-9 shrink-0 rounded-md border border-border px-3 text-sm font-medium hover:bg-surface-2">
        Add
      </button>
    </div>
  );
}
