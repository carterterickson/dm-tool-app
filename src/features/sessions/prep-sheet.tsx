"use client";

import { readScene, sceneText } from "@/features/blocks/scene";
import { useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import { MentionTextarea } from "@/features/lore/mention-textarea";
import type { SearchEntry } from "@/features/lore/search";
import { Markdown } from "@/lib/markdown";
import { makeResolver } from "@/features/lore/resolver";
import { savePrep, setPrepBlocks, setPrepMeta } from "./actions";
import { saveBlockField } from "@/features/blocks/actions";
import type { PrepBlock } from "@/features/blocks/catalog";
import { SparePicker, TonightPicker, type SaveBlockField } from "./prep-blocks";
import { DevelopBlocks } from "./prep-develop";
import { linkStep } from "@/lib/step-link";
import { StepListener } from "@/lib/step-listener";
import { useFitViewport } from "@/lib/use-fit-viewport";
import { StrongStartStep } from "./prep-start";
import { pitchStrongStarts } from "./start-ai";
import { PrepTimer } from "./clocks";
import Link from "next/link";
import { suggestPrep, type SuggestResult } from "@/features/ai/prep-suggest";
import { RehearseAloud } from "./prep-rehearse";
import { rehearseLines, replaceLine } from "./prep-rehearse-lines";
import { npcCardAi } from "@/features/ai/npc-card";
import type { NpcCardAiCall } from "./npc-card-builder";
import { SpotlightPicker, WorldTurnList, type PlanData } from "./prep-plan";
import { captureIdea } from "@/features/lore/actions";
import type { NpcOption } from "./npc-cards";
import { SUGGEST_STYLES, type SuggestStyle } from "@/features/ai/prep-suggest-kinds";
import {
  DEEPEN_FIELDS,
  FOLDED_FOR,
  newId,
  passOf,
  PASSES,
  prepScore,
  sectionReady,
  shownSections,
  stepGuide,
  stepParts,
  stepScore,
  type BlockFieldMap,
  type Prep,
  type PrepBlocks,
  type PrepMeta,
} from "./prep";
import { useCloseWhenHidden } from "@/lib/close-when-hidden";

/**
 * Prep (F-04.03): three passes (Ready to play, Build it, Lock in) built around tonight's blocks.
 * The prep page shows one step at a time under a chunked progress bar, with reference beside it
 * (Carter's Dec 7 picks). Notes are lines of Markdown with @-links; a step is ready when marked done
 * (block steps count their own way). Autosaves a second after the last change.
 * `compact` is the cockpit agenda view (T-04.03.06): tick items, no editing.
 */
export function PrepSheet({
  sessionId,
  worldId,
  initial,
  index,
  compact = false,
  onSave = savePrep,
  onMeta = setPrepMeta,
  value,
  onChange,
  top,
  refs,
  ai,
  suggest,
  reference,
  npcs,
  npcAi,
  blocks,
  blockLinks,
  onBlocks = setPrepBlocks,
  onBlockField = saveBlockField,
  plan,
}: {
  sessionId: string;
  worldId: string;
  initial: Prep;
  index: SearchEntry[];
  compact?: boolean;
  onSave?: (id: string, prep: Prep) => Promise<unknown>;
  onMeta?: (id: string, meta: PrepMeta) => Promise<unknown>;
  /** Cockpit: the parent owns the prep so its Now card sees ticks straight away. */
  value?: Prep;
  onChange?: (prep: Prep) => void;
  /** Shown above the steps. */
  top?: ReactNode;
  /** Prep page: reference panels per step key (server-built), `default` for steps without their own. */
  refs?: Record<string, ReactNode>;
  /** Prep page: lines from the Character Arcs sheet and Faction tracker, shown under a step's How box. */
  reference?: Record<string, PrepReference>;
  /** Prep page: AI Suggest runs for this campaign when `ai.ready`; otherwise `ai.why` explains. */
  ai?: { campaignId: string; ready: boolean; why?: string };
  /** Dev previews: a stand-in for the AI call. */
  suggest?: Suggest;
  /** Prep page: NPCs for the NPC-card step, suggested ones first. */
  npcs?: NpcOption[];
  /** Dev previews: a stand-in for the NPC card's AI. */
  npcAi?: NpcCardAiCall;
  /** Prep page: the world's blocks, with their fields, for picking and deepening. */
  blocks?: PrepBlock[];
  /** Prep page: where "New block" and "Starter library" go. */
  blockLinks?: { newHref: string; shelfHref: string };
  onBlocks?: (id: string, blocks: PrepBlocks) => Promise<unknown>;
  onBlockField?: SaveBlockField;
  /** Prep page: PCs, tracked things and campaign context for The PCs, World turn and Plan tonight. */
  plan?: PlanData;
}) {
  const [own, setOwn] = useState(initial);
  // Blocks made on this page (Add another block), shown before the server's list catches up.
  const [made, setMade] = useState<PrepBlock[]>([]);
  const [fields, setFields] = useState<BlockFieldMap>(() => Object.fromEntries((blocks ?? []).map((b) => [b.id, b.fields])));
  const savedBlocks = useRef(JSON.stringify(initial.blocks ?? null));
  const runSuggest: Suggest | undefined =
    suggest ?? (ai?.ready ? (req) => suggestPrep({ worldId, campaignId: ai.campaignId, sessionId, ...req }) : undefined);
  const aiWhy = ai && !ai.ready ? (ai.why ?? "AI is unavailable.") : undefined;
  const runNpcAi: NpcCardAiCall | undefined = npcAi ?? (ai?.ready ? (req) => npcCardAi({ worldId, campaignId: ai.campaignId, ...req }) : undefined);
  const prep = value ?? own;
  const setPrep = onChange ?? setOwn;
  // The prep as last rendered, for saves that finish after the DM has moved on (Add another block).
  const latestPrep = useRef(prep);
  useEffect(() => {
    latestPrep.current = prep;
  });
  const [status, setStatus] = useState<"saved" | "saving" | "dirty" | "error">("saved");
  const [, start] = useTransition();
  const first = useRef(true);
  const resolve = makeResolver(worldId, index);

  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    const t = setTimeout(() => {
      start(async () => {
        setStatus("saving");
        try {
          const b = JSON.stringify(prep.blocks ?? null);
          await Promise.all([onSave(sessionId, prep), b !== savedBlocks.current && prep.blocks ? onBlocks(sessionId, prep.blocks) : null]);
          savedBlocks.current = b;
          setStatus("saved");
        } catch {
          setStatus("error");
        }
      });
    }, 800);
    return () => clearTimeout(t);
  }, [prep, sessionId, onSave, onBlocks]);

  // From the latest prep, not this render's: an AI answer can land after the DM changed something else (Codex on #520).
  const update = (fn: (p: Prep) => void) => {
    const next = structuredClone(latestPrep.current);
    fn(next);
    latestPrep.current = next;
    setStatus("dirty");
    setPrep(next);
  };
  const score = prepScore(prep);
  const writeField = (blockId: string, key: string, text: string) => {
    setFields((f) => ({ ...f, [blockId]: { ...(f[blockId] ?? {}), [key]: text } }));
    start(async () => {
      setStatus("saving");
      try {
        await onBlockField({ blockId, key, value: text });
        setStatus("saved");
      } catch {
        setStatus("error");
      }
    });
  };
  const saveText = status === "saving" ? "Saving…" : status === "dirty" ? "Unsaved" : status === "error" ? "Couldn't save. Retrying on next change." : "Saved";

  if (!compact)
    return (
      <StepsView
        prep={prep}
        update={update}
        resolve={resolve}
        worldId={worldId}
        index={index}
        saveText={saveText}
        saveError={status === "error"}
        top={top}
        refs={refs}
        suggest={runSuggest}
        aiWhy={aiWhy}
        reference={reference}
        npcs={npcs}
        npcAi={runNpcAi}
        blocks={blocks && [...blocks, ...made.filter((m) => !blocks.some((b) => b.id === m.id))]}
        blockLinks={blockLinks ?? { newHref: `/w/${worldId}/blocks/new`, shelfHref: `/w/${worldId}/blocks` }}
        fields={fields}
        writeField={writeField}
        addFields={(b) => {
          setMade((m) => [...m, b]);
          setFields((m) => ({ ...m, [b.id]: { ...b.fields, ...(m[b.id] ?? {}) } }));
          // A save can finish after the DM moved on: add it to tonight's list as it is now.
          setStatus("dirty");
          const p = latestPrep.current;
          const was = p.blocks ?? { order: [], spares: [] };
          setPrep({ ...p, blocks: { ...was, order: [...was.order.filter((x) => x !== b.id), b.id], spares: was.spares.filter((x) => x !== b.id) } });
        }}
        plan={plan}
      />
    );

  return (
    <section aria-label={compact ? "Agenda" : "Prep sheet"} className="flex flex-col gap-3">
      {!compact && (
        <div className="print:hidden">
          <PrepTimer sessionId={sessionId} initial={initial.prepSeconds} onSave={onMeta} />
        </div>
      )}
      <div className="flex items-center justify-between gap-2 text-sm">
        <span className="text-muted">
          {score.done}/{score.total} ready
        </span>
        <span role="status" className={`print:hidden ${status === "error" ? "text-bad" : "text-muted"}`}>
          {saveText}
        </span>
      </div>
      {prep.sections.map((sec, si) =>
        (sec.hidden || sec.items.length === 0) && compact ? null : (
          <div key={sec.key} className={`flex flex-col gap-1 break-inside-avoid ${sec.hidden ? "opacity-50 print:hidden" : ""}`}>
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold">{sec.title}</h3>
              {!compact && (
                <button
                  type="button"
                  className="text-xs text-muted hover:underline print:hidden"
                  onClick={() => update((p) => void (p.sections[si].hidden = !p.sections[si].hidden))}
                >
                  {sec.hidden ? "Show" : "Hide"}
                </button>
              )}
            </div>
            {!compact && !sec.hidden && sec.items.length === 0 && <p className="text-xs text-muted">{sec.hint}</p>}
            {!sec.hidden && (
              <ul className="flex flex-col gap-1">
                {sec.items.map((it, ii) => (
                  <li key={it.id} className="group flex items-start gap-2 rounded-md px-1 py-1 hover:bg-surface-2">
                    <input
                      type="checkbox"
                      checked={it.done}
                      aria-label={`Ready: ${it.text.replace(/@\[([^\]]+)\]\([^)]+\)/g, "$1")}`}
                      onChange={() => update((p) => void (p.sections[si].items[ii].done = !it.done))}
                      className="mt-1 size-4 shrink-0 accent-[var(--accent)]"
                    />
                    <div className={`min-w-0 flex-1 text-sm ${it.done && compact ? "text-muted line-through" : ""}`}>
                      <Markdown text={it.text} resolve={resolve} />
                    </div>
                    {!compact && (
                      <span className="flex shrink-0 gap-1 text-xs text-muted print:hidden sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100">
                        <button type="button" aria-label="Move up" disabled={ii === 0} onClick={() => update((p) => swap(p.sections[si].items, ii, ii - 1))} className="px-1">
                          ↑
                        </button>
                        <button type="button" aria-label="Move down" disabled={ii === sec.items.length - 1} onClick={() => update((p) => swap(p.sections[si].items, ii, ii + 1))} className="px-1">
                          ↓
                        </button>
                        <button type="button" aria-label="Remove" onClick={() => update((p) => void p.sections[si].items.splice(ii, 1))} className="px-1">
                          ✕
                        </button>
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            )}
            {!compact && !sec.hidden && <AddItem worldId={worldId} index={index} label={sec.title} onAdd={(text) => update((p) => void p.sections[si].items.push({ id: newId(), text, done: false }))} />}
          </div>
        ),
      )}
    </section>
  );
}

/** Steps whose editor is a block picker, not a list of notes. */
const BLOCK_STEPS = new Set(["blocks", "deepen", "freeze_kit"]);

const plain = (t: string) => t.replace(/@\[([^\]]+)\]\([^)]+\)/g, "$1").replace(/[*_`#>]/g, "");
const panel = "rounded-xl border border-border bg-surface";

/**
 * The prep page (Carter's Dec 7 picks): a chunked progress bar across the top (one segment per step,
 * one chunk per part), the open step, and a reference panel beside it that stays in view and shows
 * what this step needs. On phones the reference opens from a button as a sheet.
 */
/** Steps with their own tools (Carter's picks): no free-note box or generic Suggest there. */
const PLAN_STEPS = new Set(["characters", "world_turn", "strong_start"]);

function StepsView({
  prep,
  update,
  resolve,
  worldId,
  index,
  saveText,
  saveError,
  top,
  refs,
  suggest,
  aiWhy,
  reference,
  npcs,
  npcAi,
  blocks,
  blockLinks,
  fields,
  writeField,
  addFields,
  plan,
}: {
  prep: Prep;
  update: (fn: (p: Prep) => void) => void;
  resolve: ReturnType<typeof makeResolver>;
  worldId: string;
  index: SearchEntry[];
  saveText: string;
  saveError: boolean;
  top?: ReactNode;
  refs?: Record<string, ReactNode>;
  suggest?: Suggest;
  aiWhy?: string;
  reference?: Record<string, PrepReference>;
  npcs?: NpcOption[];
  npcAi?: NpcCardAiCall;
  blocks?: PrepBlock[];
  blockLinks: { newHref: string; shelfHref: string };
  fields: BlockFieldMap;
  writeField: (blockId: string, key: string, text: string) => void;
  /** A block made on this page: it joins the list, tonight's order and the field map (from the latest prep). */
  addFields: (b: PrepBlock) => void;
  plan?: PlanData;
}) {
  const sections = prep.sections;
  const shown = sections.map((s, i) => ({ s, i })).filter(({ s }) => shownSections([s]).length > 0 && !s.hidden);
  const ready = (i: number) => sectionReady(sections[i], prep, fields);
  const [open, setOpen] = useState(() => shown.find(({ i }) => !ready(i))?.i ?? shown[0]?.i ?? 0);
  const si = shown.some((x) => x.i === open) ? open : (shown[0]?.i ?? 0);
  const sec = sections[si];
  const pos = shown.findIndex((x) => x.i === si);
  const editor = useRef<HTMLElement>(null);
  const sheet = useRef<HTMLDialogElement>(null);
  useCloseWhenHidden(sheet);
  const setBlocks = (b: PrepBlocks | ((was: PrepBlocks) => PrepBlocks)) => update((p) => void (p.blocks = typeof b === "function" ? b(p.blocks ?? { order: [], spares: [] }) : b));
  const steps = stepScore(prep, fields);
  const side = useRef<HTMLElement>(null);
  useFitViewport(side);

  const go = (i: number) => {
    setOpen(i);
    requestAnimationFrame(() => {
      const top = editor.current?.getBoundingClientRect().top ?? 0;
      if (top < 0) editor.current?.scrollIntoView({ block: "start", behavior: "smooth" });
    });
  };
  // A link can open one step: …/s/<id>#step=blocks or ?step=blocks (review cards use it).
  // One outline marks the current step and slides there when the step changes (Cadence batch 2 note).
  const stepNav = useRef<HTMLElement>(null);
  const [ring, setRing] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
  useEffect(() => {
    const nav = stepNav.current;
    if (!nav) return;
    const place = () => {
      const bar = nav.querySelector<HTMLElement>('[data-step-bar="current"]');
      if (!bar) return setRing(null);
      const a = nav.getBoundingClientRect();
      const b = bar.getBoundingClientRect();
      const next = { x: b.left - a.left, y: b.top - a.top, w: b.width, h: b.height };
      setRing((r) => (r && r.x === next.x && r.y === next.y && r.w === next.w && r.h === next.h ? r : next));
    };
    place();
    const ro = new ResizeObserver(place);
    ro.observe(nav);
    return () => ro.disconnect();
  });
  const goRef = useRef(go);
  const keys = sections.map((s) => s.key).join(",");
  useEffect(() => {
    goRef.current = go;
  });
  useEffect(() => {
    const open = () => {
      const key = linkStep(window.location);
      const i = key ? keys.split(",").indexOf(key) : -1;
      if (i >= 0) goRef.current(i);
    };
    open();
    window.addEventListener("hashchange", open);
    return () => window.removeEventListener("hashchange", open);
  }, [keys]);
  const prev = pos > 0 ? shown[pos - 1].i : null;
  const next = pos < shown.length - 1 ? shown[pos + 1].i : null;
  const pass = passOf(sec.key);
  const guide = stepGuide(sec);
  const markDone = () =>
    update((p) => {
      p.done = [...new Set([...(p.done ?? []), sec.key])];
    });
  const markOpen = () => update((p) => void (p.done = (p.done ?? []).filter((k) => k !== sec.key)));
  const marked = !!prep.done?.includes(sec.key);
  const isReady = ready(si);
  // Bar groups: steps outside the passes (session zero, debrief seeds) first, then each pass.
  const groups = [
    { key: "top", title: "Before you start", rows: shown.filter(({ s }) => !passOf(s.key)) },
    ...PASSES.map((p) => ({ key: p.key, title: p.title, rows: shown.filter(({ s }) => p.steps.includes(s.key)) })),
  ].filter((g) => g.rows.length > 0);

  // Reference for this step: the page's server-built panels, then notes folded into this step.
  const folded = (FOLDED_FOR[sec.key] ?? []).map((k) => sections.find((s) => s.key === k)).filter((s): s is NonNullable<typeof s> => !!s && s.items.length > 0);
  const refBody = (
    <div className="flex flex-col gap-4">
      {reference?.[sec.key] && <ReferenceBox r={reference[sec.key]} />}
      {folded.map((f) => (
        <section key={f.key} aria-label={`From your notes: ${f.title}`} className="flex flex-col gap-1">
          <h4 className="text-xs font-semibold text-muted">From your notes · {f.title}</h4>
          <ul className="flex flex-col gap-1 text-sm">
            {f.items.map((it) => (
              <li key={it.id} className="flex gap-2">
                <span aria-hidden="true" className="text-muted">
                  ·
                </span>
                <Markdown text={it.text} resolve={resolve} className="min-w-0 flex-1" />
              </li>
            ))}
          </ul>
        </section>
      ))}
      {/* Every step's panel stays mounted (hidden when not current), so a reminder handled in
          Look back stays handled after moving between steps. */}
      {refs &&
        Object.entries(refs).map(([k, node]) => (
          <div key={k} className={k === (refs[sec.key] ? sec.key : "default") ? "flex flex-col gap-4" : "hidden"}>
            {node}
          </div>
        ))}
    </div>
  );

  return (
    <div className="flex flex-col gap-4">
      <StepListener
        onStep={(k) => {
          const i = keys.split(",").indexOf(k);
          if (i >= 0) goRef.current(i);
        }}
      />
      {top}
      <nav ref={stepNav} aria-label="Prep steps" className="relative print:hidden">
        {ring && <span aria-hidden="true" className="step-outline" style={{ transform: `translate(${ring.x}px, ${ring.y}px)`, width: ring.w, height: ring.h }} />}
        {/* Each step is at least as wide as its name, so every name reads in full and the group
            names sit on one line (note #373); groups wrap to a second row only when they can't fit. */}
        <ol className="flex flex-wrap gap-x-4 gap-y-3">
          {groups.map((g) => (
            <li key={g.key} className="flex min-w-0 flex-col gap-1.5 sm:min-w-max" style={{ flexGrow: g.rows.reduce((n, { s }) => n + Math.min(9, stepParts(s, prep, fields).total), 0), flexBasis: 0 }}>
              <span className="whitespace-nowrap text-xs font-semibold text-muted">{g.title}</span>
              <ol className="flex gap-1.5">
                {g.rows.map(({ s, i }) => {
                  const parts = stepParts(s, prep, fields);
                  const n = Math.min(9, parts.total);
                  const lit = parts.total ? Math.round((parts.done / parts.total) * n) : 0;
                  const current = i === si;
                  return (
                    <li key={s.key} className="min-w-0 sm:min-w-max" style={{ flexGrow: n, flexBasis: 0 }}>
                      <button
                        type="button"
                        onClick={() => go(i)}
                        aria-label={`${s.title}${ready(i) ? ", ready" : `, ${parts.done} of ${parts.total} parts done`}`}
                        aria-current={current ? "step" : undefined}
                        className="group flex w-full flex-col gap-1 rounded-md pt-0.5 text-left"
                      >
                        <span aria-hidden="true" data-step-bar={current ? "current" : undefined} className="flex h-[7px] w-full gap-0.5 rounded">
                          {Array.from({ length: n }, (_, k) => (
                            <span key={k} className={`flex-1 rounded-[3px] ${k < lit ? "bg-step-done" : "bg-border group-hover:bg-muted/40"}`} />
                          ))}
                        </span>
                        <span className={`hidden whitespace-nowrap text-xs sm:block ${current ? "font-semibold text-text" : "text-muted group-hover:text-text"}`}>{s.title}</span>
                      </button>
                    </li>
                  );
                })}
              </ol>
            </li>
          ))}
        </ol>
        <div role="progressbar" aria-label="Steps ready" aria-valuemin={0} aria-valuemax={steps.total} aria-valuenow={steps.done} className="mt-2 text-xs text-muted sm:sr-only">
          {steps.done} of {steps.total} steps ready · now: {sec.title}
        </div>
      </nav>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start">
        <section ref={editor} aria-labelledby="prep-step-h" className={`${panel} flex scroll-mt-20 flex-col gap-3 p-4 print:hidden sm:p-5`}>
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="eyebrow">
                {pass ? pass.title : "Before you start"} · step {pos + 1} of {shown.length}
              </p>
              <h3 id="prep-step-h" className="text-xl font-semibold tracking-tight">
                {sec.title}
              </h3>
              <p className="text-sm text-muted">{sec.hint}</p>
            </div>
            <button
              type="button"
              onClick={() => sheet.current?.showModal()}
              className="min-h-10 shrink-0 rounded-md border border-border px-3 text-sm font-medium hover:bg-surface-2 lg:hidden"
            >
              Reference
            </button>
          </div>
          {guide && guide.how.length > 0 && (
            <details className="rounded-lg bg-surface-2 px-3 py-2 text-sm">
              <summary className="cursor-pointer text-xs font-semibold text-muted">How to do this step</summary>
              <ul className="mt-1 flex list-disc flex-col gap-0.5 pl-4">
                {guide.how.map((h) => (
                  <li key={h}>{h}</li>
                ))}
              </ul>
            </details>
          )}
          {BLOCK_STEPS.has(sec.key) && !blocks && <p className="text-sm text-muted">Blocks show here on the session&rsquo;s prep page.</p>}
          {sec.key === "characters" && plan && (
            <SpotlightPicker
              pcs={plan.pcs}
              value={prep.spotlight ?? []}
              onChange={(v) => update((p) => void (p.spotlight = v))}
              tonight={(prep.blocks?.order ?? []).map((id) => blocks?.find((b) => b.id === id)).filter((b): b is PrepBlock => !!b)}
              ai={plan.fake ? { worldId, campaignId: worldId } : plan.ai}
              suggest={plan.fake?.suggest}
              saveIdea={
                plan.fake
                  ? async () => {}
                  : async (text) => {
                      const form = new FormData();
                      form.set("worldId", worldId);
                      form.set("text", text);
                      await captureIdea(form);
                    }
              }
            />
          )}
          {sec.key === "world_turn" && plan && (
            <WorldTurnList tracked={plan.tracked} value={prep.turn} onChange={(v) => update((p) => void (p.turn = v))} attach={plan.attach} ai={plan.ai} world={plan.world} preview={plan.preview} />
          )}
          {sec.key === "blocks" && blocks && (
            <TonightPicker
              blocks={blocks}
              value={prep.blocks}
              onChange={setBlocks}
              {...blockLinks}
              ctx={plan ? { ...plan.ctx, spotlight: (prep.spotlight ?? []).map((x) => x.pc) } : undefined}
              worldId={worldId}
              ai={plan?.fake ? { worldId, campaignId: worldId } : (plan?.ai ?? null)}
              ideaApi={plan?.fake?.blockIdeas}
              preview={!!plan?.preview}
              onMade={addFields}
            />
          )}
          {sec.key === "deepen" && blocks && (
            <DevelopBlocks
              blocks={blocks}
              value={prep.blocks}
              onChange={setBlocks}
              fields={fields}
              onField={writeField}
              worldId={worldId}
              index={index}
              ai={plan?.fake ? { worldId, campaignId: worldId } : (plan?.ai ?? null)}
              suggest={plan?.fake?.suggest}
              context={tonightContext(prep, plan)}
              secrets={(sections.find((s) => s.key === "secrets")?.items ?? []).map((i) => plain(i.text))}
              people={{ npcs, ai: npcAi, aiWhy }}
            />
          )}
          {sec.key === "freeze_kit" && blocks && <SparePicker blocks={blocks} value={prep.blocks} onChange={setBlocks} {...blockLinks} />}
          {sec.key === "strong_start" && blocks && (() => {
            const first = blocks.find((b) => b.id === prep.blocks?.order[0]);
            const spot = (prep.spotlight ?? []).map((x) => ({ pick: x, pc: plan?.pcs.find((p) => p.id === x.pc) })).filter((x) => x.pc);
            return (
              <StrongStartStep
                first={first}
                value={prep.start}
                onChange={(v) => update((p) => void (p.start = v))}
                readAloud={first ? (fields[first.id]?.read_aloud ?? "") : ""}
                onReadAloud={(t) => first && writeField(first.id, "read_aloud", t)}
                ctx={{ spotlight: spot.map((x) => x.pc!.name), pcs: (plan?.pcs ?? []).map((p) => p.name), threads: plan?.ctx.threads ?? [] }}
                pitchInput={() => ({
                  // Cut to the pitch's limits: notes and moments can be longer than a pitch reads.
                  block: first ? { name: first.name.slice(0, 200), summary: first.summary.slice(0, 600), kind: [first.type, first.variant].filter(Boolean).join(" · ").slice(0, 120) } : null,
                  lastTime: (sections.find((s) => s.key === "look_back")?.items ?? []).map((i) => plain(i.text).slice(0, 600)).slice(0, 12),
                  threads: (plan?.ctx.threads ?? []).map((t) => t.slice(0, 200)).slice(0, 12),
                  spotlight: spot.slice(0, 6).map((x) => ({ name: x.pc!.name.slice(0, 120), goal: [x.pc!.goals.short, x.pc!.goals.mid].filter(Boolean).join("; ").slice(0, 400), moment: x.pick.text.slice(0, 400) })),
                  world: worldNews(prep, plan).map((w) => w.slice(0, 300)),
                })}
                pitch={plan?.fake?.pitch ?? (plan?.ai ? pitchStrongStarts : undefined)}
                ai={plan?.fake ? { worldId, campaignId: worldId } : (plan?.ai ?? null)}
                suggest={plan?.fake?.suggest}
                worldId={worldId}
                searchIndex={index}
              />
            );
          })()}
          {sec.key === "review" && blocks && (
            <RehearseAloud
              lines={rehearseLines(prep.blocks?.order ?? [], blocks, fields)}
              onReplace={(line, next) => writeField(line.blockId, line.key, replaceLine(fields[line.blockId]?.[line.key] ?? blocks.find((b) => b.id === line.blockId)?.fields[line.key] ?? "", line, next))}
              ai={plan?.fake ? { worldId, campaignId: worldId } : (plan?.ai ?? null)}
              suggest={plan?.fake?.suggest}
            />
          )}
          {sec.items.length > 0 && (
            <div className="flex flex-col gap-1">
            {/* Note #401: these lines read as part of the tool until they had a name. */}
            <h4 className="text-sm font-semibold">Your notes for this step</h4>
            <p className="text-xs text-muted">Notes saved on {sec.title}. Keep them as reminders, or remove any you don&rsquo;t need.</p>
            <ul aria-label={`${sec.title} notes`} className="flex flex-col gap-1">
              {sec.items.map((it, ii) => (
                <ItemRow
                  key={it.id}
                  text={it.text}
                  resolve={resolve}
                  first={ii === 0}
                  last={ii === sec.items.length - 1}
                  onUp={() => update((p) => swap(p.sections[si].items, ii, ii - 1))}
                  onDown={() => update((p) => swap(p.sections[si].items, ii, ii + 1))}
                  onRemove={() => update((p) => void p.sections[si].items.splice(ii, 1))}
                />
              ))}
            </ul>
            </div>
          )}
          {!BLOCK_STEPS.has(sec.key) && !(plan && PLAN_STEPS.has(sec.key)) && (
            <AddItem key={sec.key} worldId={worldId} index={index} label={sec.title} onAdd={(text) => update((p) => void p.sections[si].items.push({ id: newId(), text, done: false }))} />
          )}
          {(suggest || aiWhy) && !BLOCK_STEPS.has(sec.key) && !(plan && PLAN_STEPS.has(sec.key)) && (
            <SuggestPanel
              key={`suggest-${sec.key}`}
              suggest={suggest}
              why={aiWhy}
              step={{ key: sec.key, title: sec.title, items: sec.items.map((i) => i.text) }}
              others={sections.filter((s) => s.key !== sec.key && !s.hidden && s.items.length > 0).map((s) => ({ key: s.key, title: s.title, items: s.items.map((i) => i.text) }))}
              resolve={resolve}
              onAdd={(text) => update((p) => void p.sections[si].items.push({ id: newId(), text, done: false }))}
            />
          )}
          <div className="mt-2 flex flex-wrap items-center gap-2 border-t border-border pt-3">
            {prev !== null && (
              <button type="button" onClick={() => go(prev)} className="min-h-9 rounded-md border border-border px-3 text-sm hover:bg-surface-2">
                Back
              </button>
            )}
            <span role="status" className={`text-xs ${saveError ? "text-bad" : "text-muted"}`}>
              {saveText}
            </span>
            <span className="ml-auto flex flex-wrap items-center gap-2">
              {marked && (
                <button type="button" onClick={markOpen} className="min-h-9 rounded-md px-2 text-sm text-muted hover:text-text">
                  Not done yet
                </button>
              )}
              {next !== null && (
                <button type="button" onClick={() => go(next)} className="min-h-9 rounded-md px-2 text-sm font-medium text-accent hover:underline">
                  Skip for now
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  if (!BLOCK_STEPS.has(sec.key)) markDone();
                  if (next !== null) go(next);
                }}
                className="min-h-9 rounded-md bg-accent px-3 text-sm font-semibold text-accent-text hover:opacity-90"
              >
                {next !== null ? `${isReady || BLOCK_STEPS.has(sec.key) ? "Next" : "Done"}: ${sections[next].title}` : isReady ? "All set" : "Done"}
              </button>
            </span>
          </div>
        </section>

        <aside ref={side} aria-label="For this step" className={`${panel} hidden flex-col gap-3 bg-surface-2 p-4 shadow-none print:hidden lg:sticky lg:top-4 lg:flex lg:max-h-[calc(100vh-2rem)] lg:overflow-y-auto`}>
          <div className="flex items-baseline justify-between gap-2">
            <h3 className="text-sm font-semibold">For this step</h3>
            <span className="text-xs text-muted">{sec.title}</span>
          </div>
          {refBody}
        </aside>
      </div>

      <dialog ref={sheet} aria-label="Reference for this step" className="m-0 mt-auto max-h-[80vh] w-full max-w-none rounded-t-2xl border border-border bg-surface p-0 text-text backdrop:bg-black/40 lg:hidden">
        <div className="sticky top-0 flex items-center justify-between gap-2 border-b border-border bg-surface px-4 py-3">
          <h3 className="font-semibold">Reference · {sec.title}</h3>
          <button type="button" onClick={() => sheet.current?.close()} className="min-h-10 rounded-md border border-border px-3 text-sm">
            Close
          </button>
        </div>
        <div className="p-4">{refBody}</div>
      </dialog>

      {/* The printout: every step and note in full, no edit controls. */}
      <div className="hidden flex-col gap-3 print:flex">
        {sections
          .filter((s) => !s.hidden && (s.items.length > 0 || s.key === "blocks" || s.key === "freeze_kit"))
          .map((s) => (
            <div key={s.key} className="break-inside-avoid">
              <h3 className="text-sm font-semibold">{s.title}</h3>
              {s.key === "blocks" && <PrintBlocks ids={prep.blocks?.order ?? []} blocks={blocks} fields={fields} resolve={resolve} />}
              {s.key === "freeze_kit" && <PrintBlocks ids={prep.blocks?.spares ?? []} blocks={blocks} fields={fields} resolve={resolve} spare />}
              <ul className="flex flex-col gap-1">
                {s.items.map((it) => (
                  <li key={it.id} className="flex items-start gap-2 text-sm">
                    <span aria-hidden="true">·</span>
                    <Markdown text={it.text} resolve={resolve} />
                  </li>
                ))}
              </ul>
            </div>
          ))}
      </div>
    </div>
  );
}

/** Strong start (until its own flow lands): the first block tonight, with its read-aloud if written. */
/** This week's world turn as plain lines for the AI. */
function worldNews(prep: Prep, plan?: PlanData) {
  const moved = (plan?.tracked ?? []).filter((t) => (prep.turn?.moves[t.id] ?? 0) > 0).map((t) => `${t.name}: ${t.label} moves +${prep.turn!.moves[t.id]}`);
  return [...moved, ...(prep.turn?.news ?? []).map((n) => n.text)].slice(0, 12);
}

/** Tonight's spotlight moments and strong start, for Develop's AI. */
function tonightContext(prep: Prep, plan?: PlanData): Record<string, string> {
  const out: Record<string, string> = {};
  for (const x of prep.spotlight ?? []) {
    const pc = plan?.pcs.find((p) => p.id === x.pc);
    if (pc && x.text.trim()) out[`Spotlight tonight: ${pc.name}`] = x.text.trim();
  }
  if (prep.start?.happening) out["Tonight's strong start"] = `${prep.start.title ? `${prep.start.title}: ` : ""}${prep.start.happening}`;
  return out;
}

/** Printout: each block in order with what Deepen filled in. */
function PrintBlocks({ ids, blocks, fields, resolve, spare }: { ids: string[]; blocks?: PrepBlock[]; fields: BlockFieldMap; resolve: ReturnType<typeof makeResolver>; spare?: boolean }) {
  const list = ids.map((id) => blocks?.find((b) => b.id === id)).filter((b): b is PrepBlock => !!b);
  if (!list.length) return null;
  return (
    <ol className="mb-2 flex flex-col gap-2">
      {list.map((b, i) => (
        <li key={b.id} className="break-inside-avoid text-sm">
          <p className="font-semibold">
            {spare ? "Spare" : i === 0 ? "Strong start" : `Block ${i + 1}`}: {b.name}
          </p>
          {DEEPEN_FIELDS.filter((f) => fields[b.id]?.[f.key]?.trim()).map((f) => (
            <div key={f.key} className="pl-3">
              <span className="text-xs font-semibold">{f.label}: </span>
              <Markdown text={f.key === "scene" ? sceneText(readScene(fields[b.id][f.key])) : fields[b.id][f.key]} resolve={resolve} />
            </div>
          ))}
        </li>
      ))}
    </ol>
  );
}

/** A note on a step: text with @-links, reorder and remove. No checkbox (Carter, Dec 7: "ready for what?"). */
function ItemRow({
  text,
  resolve,
  first,
  last,
  onUp,
  onDown,
  onRemove,
}: {
  text: string;
  resolve: ReturnType<typeof makeResolver>;
  first: boolean;
  last: boolean;
  onUp: () => void;
  onDown: () => void;
  onRemove: () => void;
}) {
  return (
    <li className="group flex items-start gap-2.5 rounded-md px-1.5 py-1.5 hover:bg-surface-2">
      <span aria-hidden="true" className="mt-0.5 text-muted">
        ·
      </span>
      <div className="min-w-0 flex-1 text-sm">
        <Markdown text={text} resolve={resolve} />
      </div>
      <span className="flex shrink-0 gap-1 text-xs text-muted sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100">
        <button type="button" aria-label={`Move up: ${plain(text).slice(0, 40)}`} disabled={first} onClick={onUp} className="px-1">
          ↑
        </button>
        <button type="button" aria-label={`Move down: ${plain(text).slice(0, 40)}`} disabled={last} onClick={onDown} className="px-1">
          ↓
        </button>
        <button type="button" aria-label={`Remove: ${plain(text).slice(0, 40)}`} onClick={onRemove} className="px-1">
          ✕
        </button>
      </span>
    </li>
  );
}

type StepCtx = { key: string; title: string; items: string[] };
export type Suggest = (req: { step: StepCtx; others: StepCtx[]; style?: SuggestStyle; previous?: string[] }) => Promise<SuggestResult>;

/** "Suggest" (stage 2): three AI options for the open step, from the world's notes and this prep. Add puts one in the checklist. */
function SuggestPanel({
  suggest,
  why,
  step,
  others,
  resolve,
  onAdd,
}: {
  suggest?: Suggest;
  why?: string;
  step: StepCtx;
  others: StepCtx[];
  resolve: ReturnType<typeof makeResolver>;
  onAdd: (text: string) => void;
}) {
  const [options, setOptions] = useState<{ text: string; why: string }[]>([]);
  const [added, setAdded] = useState<Set<number>>(new Set());
  const [style, setStyle] = useState<SuggestStyle>("again");
  const [error, setError] = useState("");
  const [busy, start] = useTransition();

  if (!suggest) return <p className="text-xs text-muted print:hidden">AI suggestions: {why}</p>;
  const run = (refine: boolean) =>
    start(async () => {
      setError("");
      const res = await suggest({ step, others, ...(refine ? { style, previous: options.map((o) => o.text) } : {}) });
      if (!res.ok) return setError(res.error);
      setOptions(res.options);
      setAdded(new Set());
    });

  return (
    <section aria-label="Suggestions" className="flex flex-col gap-2 rounded-lg border border-border p-4 print:hidden">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="text-sm font-semibold">Suggestions</h4>
        {options.length === 0 && (
          <button type="button" disabled={busy} onClick={() => run(false)} className="min-h-9 rounded-md border border-accent px-3 text-sm font-medium text-accent hover:bg-accent-soft disabled:opacity-60">
            {busy ? "Thinking…" : "Suggest 3"}
          </button>
        )}
      </div>
      {options.length === 0 && !busy && !error && <p className="text-xs text-muted">Three options from your world&rsquo;s notes and this session&rsquo;s prep. Add the one you like, then edit it.</p>}
      {options.map((o, i) => (
        <div key={i} className="flex items-start gap-3 rounded-md bg-surface-2 px-3 py-2">
          <div className="min-w-0 flex-1 text-sm">
            <Markdown text={o.text} resolve={resolve} />
            {o.why && <p className="mt-0.5 text-xs text-muted">{o.why}</p>}
          </div>
          <button
            type="button"
            disabled={added.has(i)}
            onClick={() => {
              onAdd(o.text);
              setAdded(new Set(added).add(i));
            }}
            aria-label={added.has(i) ? `Added: ${plain(o.text).slice(0, 60)}` : `Add: ${plain(o.text).slice(0, 60)}`}
            className="min-h-9 shrink-0 rounded-md bg-accent px-3 text-sm font-semibold text-accent-text disabled:bg-transparent disabled:text-muted"
          >
            {added.has(i) ? "Added ✓" : "Add"}
          </button>
        </div>
      ))}
      {options.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <label className="flex items-center gap-2 text-xs text-muted">
            New batch:
            <select value={style} onChange={(e) => setStyle(e.target.value as SuggestStyle)} className="min-h-9 rounded-md border border-border bg-surface px-2 text-sm text-text">
              {(Object.keys(SUGGEST_STYLES) as SuggestStyle[]).map((k) => (
                <option key={k} value={k}>
                  {STYLE_LABEL[k]}
                </option>
              ))}
            </select>
          </label>
          <button type="button" disabled={busy} onClick={() => run(true)} className="min-h-9 rounded-md border border-border px-3 text-sm hover:bg-surface-2 disabled:opacity-60">
            {busy ? "Thinking…" : "Suggest again"}
          </button>
        </div>
      )}
      {error && (
        <p role="alert" className="text-xs text-bad">
          {error}
        </p>
      )}
    </section>
  );
}

const STYLE_LABEL: Record<SuggestStyle, string> = { again: "Different ones", weirder: "Weirder", darker: "Darker", simpler: "Simpler", pc: "Tied to a PC's goal" };

function swap<T>(a: T[], i: number, j: number) {
  [a[i], a[j]] = [a[j], a[i]];
}

function AddItem({ worldId, index, label, onAdd }: { worldId: string; index: SearchEntry[]; label: string; onAdd: (t: string) => void }) {
  const [text, setText] = useState("");
  const add = () => {
    if (text.trim()) onAdd(text.trim());
    setText("");
  };
  return (
    <div
      className="flex gap-2 print:hidden"
      onKeyDown={(e) => {
        if (e.key === "Enter" && !e.shiftKey && !e.defaultPrevented) {
          e.preventDefault();
          add();
        }
      }}
    >
      <div className="flex-1">
        <MentionTextarea
          value={text}
          onChange={setText}
          index={index}
          worldId={worldId}
          label={`Add a note to ${label}`}
          rows={text.length > 60 ? 3 : 1}
          placeholder="Add a note… (@ to link)"
          className="min-h-9 py-1 text-sm"
        />
      </div>
      <button type="button" onClick={add} className="min-h-9 rounded-md border border-border px-3 text-sm">
        Add
      </button>
    </div>
  );
}

export type PrepReference = { title: string; href: string; lines: { text: string; warn?: string }[] };

function ReferenceBox({ r }: { r: PrepReference }) {
  return (
    <section aria-label={r.title} className="rounded-lg border border-dm-only-line bg-dm-only-soft px-3 py-2 text-sm print:hidden">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="text-xs font-semibold text-dm-only uppercase">{r.title}</p>
        <Link href={r.href} className="text-xs font-medium text-accent underline-offset-2 hover:underline">
          Open
        </Link>
      </div>
      {r.lines.length === 0 ? (
        <p className="mt-1 text-muted">Nothing here yet.</p>
      ) : (
        <ul className="mt-1 flex flex-col gap-0.5">
          {r.lines.map((l, i) => (
            <li key={i}>
              {l.text}
              {l.warn && <span className="text-warn"> · {l.warn}</span>}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
