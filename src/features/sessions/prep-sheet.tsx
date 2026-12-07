"use client";

import { useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import { MentionTextarea } from "@/features/lore/mention-textarea";
import type { SearchEntry } from "@/features/lore/search";
import { Markdown } from "@/lib/markdown";
import { makeResolver } from "@/features/lore/resolver";
import { savePrep, setPrepBlocks, setPrepMeta } from "./actions";
import { saveBlockField } from "@/features/blocks/actions";
import type { PrepBlock } from "@/features/blocks/catalog";
import { DeepenBlocks, SparePicker, TonightPicker, type SaveBlockField } from "./prep-blocks";
import { PrepTimer } from "./clocks";
import Link from "next/link";
import { suggestPrep, type SuggestResult } from "@/features/ai/prep-suggest";
import { npcCardAi } from "@/features/ai/npc-card";
import { NpcCardBuilder, type NpcCardAiCall } from "./npc-card-builder";
import type { NpcOption } from "./npc-cards";
import { SUGGEST_STYLES, type SuggestStyle } from "@/features/ai/prep-suggest-kinds";
import {
  DEEPEN_FIELDS,
  isLegacy,
  newId,
  pace,
  passMinutes,
  passOf,
  PASSES,
  prepScore,
  PREP_GOAL_MINUTES,
  sectionReady,
  shownSections,
  STEP_GUIDE,
  stepMinutes,
  stepScore,
  type BlockFieldMap,
  type Prep,
  type PrepBlocks,
  type PrepMeta,
} from "./prep";

/**
 * The prep checklist (F-04.03): three passes (Ready to play, Deepen, Lock in; Stage 3, Carter Dec 6) built
 * around tonight's blocks, with a time budget per step. Each checklist item is a line of Markdown with @-links,
 * a "ready" checkbox, reorder and remove. Autosaves a second after the last change.
 * The prep page shows it as steps (Verdigris prep A + B, Carter Dec 2): a list of the steps with
 * what's in each, one step open to edit with Back and Next, and a progress rail.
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
  rail,
  top,
  ai,
  suggest,
  reference,
  npcs,
  npcAi,
  blocks,
  blockLinks,
  onBlocks = setPrepBlocks,
  onBlockField = saveBlockField,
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
  /** Prep page: cards under Progress in the right rail (attendance, renown). */
  rail?: ReactNode;
  /** Prep page: shown above the steps (three-clue warnings). */
  top?: ReactNode;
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
}) {
  const [own, setOwn] = useState(initial);
  const [fields, setFields] = useState<BlockFieldMap>(() => Object.fromEntries((blocks ?? []).map((b) => [b.id, b.fields])));
  const savedBlocks = useRef(JSON.stringify(initial.blocks ?? null));
  const runSuggest: Suggest | undefined =
    suggest ?? (ai?.ready ? (req) => suggestPrep({ worldId, campaignId: ai.campaignId, ...req }) : undefined);
  const aiWhy = ai && !ai.ready ? (ai.why ?? "AI is unavailable.") : undefined;
  const runNpcAi: NpcCardAiCall | undefined = npcAi ?? (ai?.ready ? (req) => npcCardAi({ worldId, campaignId: ai.campaignId, ...req }) : undefined);
  const prep = value ?? own;
  const setPrep = onChange ?? setOwn;
  const [status, setStatus] = useState<"saved" | "saving" | "dirty" | "error">("saved");
  const [spent, setSpent] = useState<number | null>(null);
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

  const update = (fn: (p: Prep) => void) => {
    const next = structuredClone(prep);
    fn(next);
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
        timer={<PrepTimer sessionId={sessionId} initial={initial.prepSeconds} goalMinutes={PREP_GOAL_MINUTES} onSave={onMeta} onMinutes={setSpent} />}
        spent={spent}
        rail={rail}
        top={top}
        suggest={runSuggest}
        aiWhy={aiWhy}
        reference={reference}
        npcs={npcs}
        npcAi={runNpcAi}
        blocks={blocks}
        blockLinks={blockLinks ?? { newHref: `/w/${worldId}/blocks/new`, shelfHref: `/w/${worldId}/blocks` }}
        fields={fields}
        writeField={writeField}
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

/** Steps whose editor is a block picker, not a free checklist. */
const BLOCK_STEPS = new Set(["blocks", "deepen"]);

function deepenSummary(prep: Prep, fields: BlockFieldMap) {
  const order = prep.blocks?.order ?? [];
  if (!order.length) return "Pick blocks first";
  const deep = order.filter((id) => sectionReady({ key: "deepen", title: "", hint: "", items: [] }, { blocks: { ...prep.blocks!, order: [id] } }, fields)).length;
  return `${deep} of ${order.length} blocks deep`;
}

const plain = (t: string) => t.replace(/@\[([^\]]+)\]\([^)]+\)/g, "$1").replace(/[*_`#>]/g, "");
const panel = "rounded-xl border border-border bg-surface";

/** The prep page's steps: list (A), one step open to edit (B), progress rail. */
function StepsView({
  prep,
  update,
  resolve,
  worldId,
  index,
  saveText,
  saveError,
  timer,
  spent,
  rail,
  top,
  suggest,
  aiWhy,
  reference,
  npcs,
  npcAi,
  blocks,
  blockLinks,
  fields,
  writeField,
}: {
  prep: Prep;
  update: (fn: (p: Prep) => void) => void;
  resolve: ReturnType<typeof makeResolver>;
  worldId: string;
  index: SearchEntry[];
  saveText: string;
  saveError: boolean;
  timer: ReactNode;
  /** Minutes on the prep timer, once it has been started. */
  spent?: number | null;
  rail?: ReactNode;
  top?: ReactNode;
  suggest?: Suggest;
  aiWhy?: string;
  reference?: Record<string, PrepReference>;
  npcs?: NpcOption[];
  npcAi?: NpcCardAiCall;
  blocks?: PrepBlock[];
  blockLinks: { newHref: string; shelfHref: string };
  fields: BlockFieldMap;
  writeField: (blockId: string, key: string, text: string) => void;
}) {
  const sections = prep.sections;
  // Steps listed: real indexes into prep.sections, empty legacy steps left out.
  const shown = sections.map((s, i) => ({ s, i })).filter(({ s }) => shownSections([s]).length > 0);
  const ready = (i: number) => sectionReady(sections[i], prep, fields);
  const [open, setOpen] = useState(() => shown.find(({ s, i }) => !s.hidden && !ready(i))?.i ?? shown[0]?.i ?? 0);
  const si = shown.some((x) => x.i === open) ? open : (shown[0]?.i ?? 0);
  const sec = sections[si];
  const pos = shown.findIndex((x) => x.i === si);
  const editor = useRef<HTMLElement>(null);
  const steps = stepScore(prep, fields);
  const setBlocks = (b: PrepBlocks) => update((p) => void (p.blocks = b));
  const items = prepScore(prep);
  const pct = steps.total ? Math.round((steps.done / steps.total) * 100) : 0;

  const go = (i: number, scroll: boolean) => {
    setOpen(i);
    // Phones show the editor under the list: bring it into view.
    if (scroll && !window.matchMedia("(min-width: 1024px)").matches)
      requestAnimationFrame(() => editor.current?.scrollIntoView({ block: "start", behavior: "smooth" }));
  };
  const prev = pos > 0 ? shown[pos - 1].i : null;
  const next = pos < shown.length - 1 ? shown[pos + 1].i : null;
  const pass = passOf(sec.key);
  const guide = STEP_GUIDE[sec.key];
  // No pace line until a minute has passed: at 0 every later step would read as "ahead".
  const where = !spent ? null : pace(shown.map((x) => x.s), pos, spent);
  // Nav groups: steps outside the passes (session zero, seeds) first, then each pass, then old-checklist notes.
  const groups = [
    { key: "top", title: "", blurb: "", minutes: 0, rows: shown.filter(({ s }) => !passOf(s.key) && !isLegacy(s.key)) },
    ...PASSES.map((p, n) => ({ key: p.key, title: `Pass ${n + 1} · ${p.title}`, blurb: p.blurb, minutes: passMinutes(p), rows: shown.filter(({ s }) => p.steps.includes(s.key)) })),
    { key: "legacy", title: "Other notes", blurb: "From the old checklist", minutes: 0, rows: shown.filter(({ s }) => isLegacy(s.key)) },
  ].filter((g) => g.rows.length > 0);

  return (
    <div className="flex flex-col gap-4">
      {top}
      {timer && (
        <div className={`${panel} flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 print:hidden`}>
          <p className="text-sm">
            <span className="font-semibold">Prep in three passes.</span>{" "}
            <span className="text-muted">Pass 1 gets you ready to play in about 20 minutes. Deepen when you have time, then lock in on game day.</span>
          </p>
          <div className="sm:ml-auto">{timer}</div>
        </div>
      )}
      <div className="grid grid-cols-[minmax(0,1fr)] gap-5 xl:grid-cols-[minmax(0,1fr)_19rem] xl:items-start">
        <div className="grid grid-cols-[minmax(0,1fr)] gap-4 print:hidden lg:grid-cols-[17rem_minmax(0,1fr)] lg:items-start">
          <nav aria-label="Prep steps" className={`${panel} flex flex-col gap-1 p-1.5`}>
            {groups.map((g) => (
              <div key={g.key} role="group" aria-label={g.title || "Before you start"}>
                {g.title && (
                  <div className="flex items-baseline justify-between gap-2 px-3 pb-1 pt-2.5">
                    <p className="text-xs font-semibold uppercase tracking-wide text-accent">{g.title}</p>
                    {g.minutes > 0 && <span className="font-mono text-[11px] text-muted tabular-nums">~{g.minutes}m</span>}
                  </div>
                )}
                <ol className="flex flex-col">
                  {g.rows.map(({ s, i }) => {
                    const summary =
                      s.key === "blocks"
                        ? (prep.blocks?.order ?? []).map((id) => blocks?.find((b) => b.id === id)?.name).filter(Boolean).join(" · ")
                        : s.key === "deepen"
                          ? ""
                          : s.items.map((it) => plain(it.text)).join(" · ");
                    return (
                      <li key={s.key}>
                        <button
                          type="button"
                          onClick={() => go(i, true)}
                          aria-label={`${s.title}${ready(i) ? ", ready" : s.hidden ? ", hidden" : ""}`}
                          aria-describedby={`prep-sum-${s.key}`}
                          aria-current={i === si ? "step" : undefined}
                          className={`flex w-full items-start gap-3 rounded-lg px-3 py-2.5 text-left ${i === si ? "bg-accent-soft" : "hover:bg-surface-2"} ${s.hidden ? "opacity-50" : ""}`}
                        >
                          <span
                            aria-hidden="true"
                            className={`mt-0.5 grid size-5 shrink-0 place-items-center rounded-full border-[1.5px] text-[11px] font-bold ${ready(i) ? "border-accent bg-accent text-accent-text" : "border-muted text-muted"}`}
                          >
                            {ready(i) ? "✓" : ""}
                          </span>
                          <span className="flex min-w-0 flex-col">
                            <span className={`text-sm ${i === si ? "font-semibold" : "font-medium"}`}>{s.title}</span>
                            <span id={`prep-sum-${s.key}`} className="line-clamp-1 text-xs text-muted">
                              {s.hidden ? "Hidden" : summary || (s.key === "deepen" ? deepenSummary(prep, fields) : "Not started")}
                            </span>
                          </span>
                          {stepMinutes(s.key) > 0 && <span className="ml-auto shrink-0 pt-0.5 font-mono text-xs text-muted tabular-nums">{stepMinutes(s.key)}m</span>}
                        </button>
                      </li>
                    );
                  })}
                </ol>
              </div>
            ))}
          </nav>

          <section ref={editor} aria-labelledby="prep-step-h" className={`${panel} flex scroll-mt-20 flex-col gap-3 p-4 sm:p-5`}>
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="eyebrow">
                  {pass ? `Pass ${PASSES.indexOf(pass) + 1} · ${pass.title}` : isLegacy(sec.key) ? "Other notes" : `Step ${pos + 1} of ${shown.length}`}
                  {guide && guide.minutes > 0 && ` · ${guide.minutes} minutes`}
                </p>
                <h3 id="prep-step-h" className="text-xl font-semibold tracking-tight">
                  {sec.title}
                </h3>
                <p className="text-sm text-muted">{sec.hint}</p>
                {where && guide && (
                  <p role="status" aria-label="Prep pace" className={`mt-1 text-xs font-medium ${where.behind ? "text-warn" : "text-good"}`}>
                    {where.behind ? `${where.behind} min behind. Good enough is fine.` : where.ahead ? `${where.ahead} min ahead` : "On pace"}
                  </p>
                )}
              </div>
              <button
                type="button"
                className="shrink-0 rounded-md px-2 py-1 text-xs text-muted hover:bg-surface-2 hover:text-text"
                onClick={() => update((p) => void (p.sections[si].hidden = !p.sections[si].hidden))}
              >
                {sec.hidden ? "Show step" : "Hide step"}
              </button>
            </div>
            {sec.hidden ? (
              <p className="text-sm text-muted">Hidden from the checklist, the cockpit agenda and the printout.</p>
            ) : (
              <>
                {guide && (
                  <div className="rounded-lg bg-surface-2 px-3 py-2 text-sm">
                    <p className="text-xs font-semibold text-muted">How</p>
                    <ul className="mt-1 flex list-disc flex-col gap-0.5 pl-4">
                      {guide.how.map((h) => (
                        <li key={h}>{h}</li>
                      ))}
                    </ul>
                    {(sec.key === "idea_shelf" || sec.key === "blocks") && (
                      <Link href={`/w/${worldId}/inbox`} className="mt-1.5 inline-block text-sm font-medium text-accent underline-offset-2 hover:underline">
                        Open your Inbox
                      </Link>
                    )}
                  </div>
                )}
                {reference?.[sec.key] && <ReferenceBox r={reference[sec.key]} />}
                {(sec.key === "blocks" || sec.key === "deepen" || sec.key === "freeze_kit") && !blocks && (
                  <p className="text-sm text-muted">Blocks show here on the session&rsquo;s prep page.</p>
                )}
                {sec.key === "blocks" && blocks && <TonightPicker blocks={blocks} value={prep.blocks} onChange={setBlocks} {...blockLinks} />}
                {sec.key === "deepen" && blocks && (
                  <DeepenBlocks blocks={blocks} value={prep.blocks} onChange={setBlocks} fields={fields} onField={writeField} worldId={worldId} index={index} />
                )}
                {sec.key === "freeze_kit" && blocks && <SparePicker blocks={blocks} value={prep.blocks} onChange={setBlocks} {...blockLinks} />}
                {sec.items.length > 0 && (
                  <p className="text-xs font-medium text-muted">Checklist · tick each item once it&rsquo;s ready</p>
                )}
                {sec.items.length > 0 && (
                  <ul aria-label={`${sec.title} checklist`} className="flex flex-col gap-1">
                    {sec.items.map((it, ii) => (
                      <ItemRow
                        key={it.id}
                        text={it.text}
                        done={it.done}
                        resolve={resolve}
                        first={ii === 0}
                        last={ii === sec.items.length - 1}
                        onToggle={() => update((p) => void (p.sections[si].items[ii].done = !it.done))}
                        onUp={() => update((p) => swap(p.sections[si].items, ii, ii - 1))}
                        onDown={() => update((p) => swap(p.sections[si].items, ii, ii + 1))}
                        onRemove={() => update((p) => void p.sections[si].items.splice(ii, 1))}
                      />
                    ))}
                  </ul>
                )}
                {sec.key === "npcs" && npcs && (
                  <NpcCardBuilder npcs={npcs} ai={npcAi} aiWhy={aiWhy} onAdd={(text) => update((p) => void p.sections[si].items.push({ id: newId(), text, done: false }))} />
                )}
                {!BLOCK_STEPS.has(sec.key) && (
                <AddItem
                  key={sec.key}
                  worldId={worldId}
                  index={index}
                  label={sec.title}
                  template={guide?.template}
                  onAdd={(text) => update((p) => void p.sections[si].items.push({ id: newId(), text, done: false }))}
                />
                )}
                {(suggest || aiWhy) && !BLOCK_STEPS.has(sec.key) && (
                  <SuggestPanel
                    key={`suggest-${sec.key}`}
                    suggest={suggest}
                    why={aiWhy}
                    step={{ key: sec.key, title: sec.title, items: sec.items.map((i) => i.text) }}
                    others={shown.map((x) => x.s).filter((s) => s.key !== sec.key && !s.hidden).map((s) => ({ key: s.key, title: s.title, items: s.items.map((i) => i.text) }))}
                    resolve={resolve}
                    onAdd={(text) => update((p) => void p.sections[si].items.push({ id: newId(), text, done: false }))}
                  />
                )}
              </>
            )}
            <div className="mt-2 flex flex-wrap items-center gap-2 border-t border-border pt-3">
              {prev !== null && (
                <button type="button" onClick={() => go(prev, false)} className="min-h-9 rounded-md border border-border px-3 text-sm hover:bg-surface-2">
                  Back
                </button>
              )}
              {next !== null && (
                <button type="button" onClick={() => go(next, false)} className="min-h-9 rounded-md bg-accent px-3 text-sm font-semibold text-accent-text hover:opacity-90">
                  Good enough, next: {sections[next].title}
                </button>
              )}
              <span role="status" className={`ml-auto text-xs ${saveError ? "text-bad" : "text-muted"}`}>
                {saveText}
              </span>
            </div>
          </section>
        </div>

        <aside aria-label="Prep progress" className="flex flex-col gap-4 print:hidden">
          <section aria-labelledby="prep-progress-h" className={`${panel} flex flex-col gap-2 p-4`}>
            <h3 id="prep-progress-h" className="text-sm font-semibold">
              Progress
            </h3>
            <p className="text-4xl font-semibold leading-none tracking-tight">
              {steps.done}
              <span className="text-xl font-medium text-muted">/{steps.total}</span>
              <span className="sr-only"> steps ready</span>
            </p>
            <div className="h-1.5 overflow-hidden rounded-full bg-surface-2" role="progressbar" aria-label="Steps ready" aria-valuemin={0} aria-valuemax={steps.total} aria-valuenow={steps.done}>
              <div className="h-full rounded-full bg-accent" style={{ width: `${pct}%` }} />
            </div>
            <p className="text-xs text-muted">
              {items.done} of {items.total} items ready
            </p>
          </section>
          {rail}
        </aside>
      </div>

      {/* The printout: every step in full, no edit controls. */}
      <div className="hidden flex-col gap-3 print:flex">
        {shown
          .map((x) => x.s)
          .filter((s) => !s.hidden)
          .map((s) => (
            <div key={s.key} className="break-inside-avoid">
              <h3 className="text-sm font-semibold">{s.title}</h3>
              {s.key === "blocks" && <PrintBlocks ids={prep.blocks?.order ?? []} blocks={blocks} fields={fields} resolve={resolve} />}
              {s.key === "freeze_kit" && <PrintBlocks ids={prep.blocks?.spares ?? []} blocks={blocks} fields={fields} resolve={resolve} spare />}
              <ul className="flex flex-col gap-1">
                {s.items.map((it) => (
                  <li key={it.id} className="flex items-start gap-2 text-sm">
                    <span aria-hidden="true">{it.done ? "☑" : "☐"}</span>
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
              <Markdown text={fields[b.id][f.key]} resolve={resolve} />
            </div>
          ))}
        </li>
      ))}
    </ol>
  );
}

function ItemRow({
  text,
  done,
  resolve,
  first,
  last,
  onToggle,
  onUp,
  onDown,
  onRemove,
}: {
  text: string;
  done: boolean;
  resolve: ReturnType<typeof makeResolver>;
  first: boolean;
  last: boolean;
  onToggle: () => void;
  onUp: () => void;
  onDown: () => void;
  onRemove: () => void;
}) {
  return (
    <li className="group flex items-start gap-2.5 rounded-md px-1.5 py-1.5 hover:bg-surface-2">
      <input type="checkbox" checked={done} aria-label={`Ready: ${plain(text)}`} onChange={onToggle} className="mt-0.5 size-4 shrink-0 accent-[var(--accent)]" />
      <div className={`min-w-0 flex-1 text-sm ${done ? "text-muted" : ""}`}>
        <Markdown text={text} resolve={resolve} />
      </div>
      <span className="flex shrink-0 gap-1 text-xs text-muted sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100">
        <button type="button" aria-label="Move up" disabled={first} onClick={onUp} className="px-1">
          ↑
        </button>
        <button type="button" aria-label="Move down" disabled={last} onClick={onDown} className="px-1">
          ↓
        </button>
        <button type="button" aria-label="Remove" onClick={onRemove} className="px-1">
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

function AddItem({ worldId, index, label, template, onAdd }: { worldId: string; index: SearchEntry[]; label: string; template?: string; onAdd: (t: string) => void }) {
  const [text, setText] = useState("");
  const add = () => {
    if (text.trim()) onAdd(text.trim());
    setText("");
  };
  return (
    <div className="flex flex-col gap-1.5 print:hidden">
      <div
        className="flex gap-2"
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
            label={`Add to ${label}`}
            rows={text.length > 60 ? 3 : 1}
            placeholder="Add… (@ to link)"
            className="min-h-9 py-1 text-sm"
          />
        </div>
        <button type="button" onClick={add} className="min-h-9 rounded-md border border-border px-3 text-sm">
          Add
        </button>
      </div>
      {template && (
        <div aria-label="Fill-in shape" role="group" className="flex flex-col gap-2 rounded-lg border border-dashed border-border px-3 py-2 text-sm">
          <p className="text-xs font-semibold text-muted">Not sure what to write? Use this shape</p>
          <p className="leading-relaxed">{template.replace(/\*\*/g, "")}</p>
          {text === template ? (
            <p className="text-xs text-muted">It&rsquo;s in the box above. Replace each &hellip; with your own words, then press Add.</p>
          ) : (
            <button type="button" onClick={() => setText(template)} className="min-h-9 self-start rounded-md border border-accent px-3 text-sm font-medium text-accent hover:bg-accent-soft">
              Put this shape in the box
            </button>
          )}
        </div>
      )}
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
