"use client";

import Link from "next/link";
import { useEffect, useRef, useState, useTransition } from "react";
import { HANDOUTS_MAX, type PrepBlock } from "@/features/blocks/catalog";
import { readScene, sceneText } from "@/features/blocks/scene";
import { blockMeta } from "@/features/blocks/blocks-shelf";
import { useFieldAi } from "@/features/ai/field-ai";
import { QuillIcon } from "@/features/create/rollers";
import { suggestFields } from "@/features/ai/field-suggest";
import { draftScene } from "@/features/blocks/scene-ai";
import { ScenePart } from "./prep-scene";
import { MentionTextarea } from "@/features/lore/mention-textarea";
import type { SearchEntry } from "@/features/lore/search";
import { buttonQuiet, input as inputCls, select } from "@/components/ui/styles";
import { DEEPEN_FIELDS, deepenDone, partsFor, type BlockFieldMap, type DevelopPart, type PrepBlocks } from "./prep";
import { CHECKS, handoutBlank, handoutFor, handoutLabel, joinRewards, PUZZLE_TYPES, readDetail, readHandout, readHandouts, REWARD_SLOTS, rewardSlots, writeHandout, writeHandouts, type HandoutPlan } from "./plan";
import type { AiCtx } from "./prep-plan";
import { NpcCardBuilder, type NpcCardAiCall } from "./npc-card-builder";
import { cardOnBlock, type NpcOption } from "./npc-cards";

const EMPTY: PrepBlocks = { order: [], spares: [] };
const fieldDef = (key: string) => DEEPEN_FIELDS.find((f) => f.key === key)!;
const lines = (t: string | undefined) => (t ?? "").split("\n").map((l) => l.trim()).filter(Boolean);

type FieldAiCall = typeof suggestFields;

/** A text box that saves when it loses focus, and when it leaves the screen (Next, Back, another block). */
function useSavedDraft(value: string, onSave: (t: string) => void) {
  const [draft, setDraft] = useState(value);
  const live = useRef({ draft, value, onSave });
  useEffect(() => {
    live.current = { draft, value, onSave };
  });
  useEffect(
    () => () => {
      const r = live.current;
      if (r.draft !== r.value) r.onSave(r.draft);
    },
    [],
  );
  return { draft, setDraft, flush: () => draft !== value && onSave(draft) };
}

/**
 * Develop blocks (Carter's pick A, Dec 7): one part per screen, per block. Part chunks at the top show
 * what's done; Back, Skip and Next walk the parts. Every part saves onto the block and has AI help
 * grounded in the campaign.
 */
export function DevelopBlocks({
  blocks,
  value,
  onChange,
  fields,
  onField,
  worldId,
  index,
  ai,
  suggest = suggestFields,
  sceneDraft = draftScene,
  context = {},
  secrets = [],
  people,
}: {
  blocks: PrepBlock[];
  value?: PrepBlocks;
  /** Takes the new blocks, or an updater run on the latest ones (for answers that land late). */
  onChange: (b: PrepBlocks | ((was: PrepBlocks) => PrepBlocks)) => void;
  fields: BlockFieldMap;
  onField: (blockId: string, key: string, text: string) => void;
  worldId: string;
  index: SearchEntry[];
  ai: AiCtx;
  suggest?: FieldAiCall;
  /** The AI's sections-and-map draft (a fake on the /dev preview). */
  sceneDraft?: typeof draftScene;
  /** Tonight's context for the AI (spotlight moments, the strong start), label → text. */
  context?: Record<string, string>;
  /** Secrets from the prep notes, offered on the Secret part. */
  secrets?: string[];
  /** NPCs (suggested first) and the AI for the NPC card on the People part (card #451). */
  people?: PeopleCtx;
}) {
  const v = value ?? EMPTY;
  const byId = new Map(blocks.map((b) => [b.id, b]));
  const order = v.order.filter((id) => byId.has(id));
  const notDone = (id: string) => {
    const d = deepenDone({ blocks: v }, id, fields);
    return d.done.length < d.total;
  };
  // The part a block opens on is fixed when it opens, so saving a part never moves the screen.
  const openPart = (x: string) => {
    const dd = deepenDone({ blocks: v }, x, fields);
    return Math.max(0, partsFor(fields[x]?.block_type || byId.get(x)?.type).findIndex((p) => !dd.done.includes(p.key)));
  };
  const [cur, setCurState] = useState(() => order.find(notDone) ?? order[0]);
  const id = cur && order.includes(cur) ? cur : order[0];
  const [partAt, setPartAt] = useState<Record<string, number>>({});
  if (id && partAt[id] === undefined) setPartAt((m) => ({ ...m, [id]: openPart(id) }));
  const setCur = (x: string) => {
    setCurState(x);
    if (partAt[x] === undefined) setPartAt((m) => ({ ...m, [x]: openPart(x) }));
  };
  if (!id) return <p className="rounded-lg bg-surface-2 px-3 py-3 text-sm text-muted">Pick tonight&rsquo;s blocks first. Each one shows up here to develop.</p>;

  const b = byId.get(id)!;
  const f = fields[id] ?? {};
  const parts = partsFor(f.block_type || b.type);
  const d = deepenDone({ blocks: v }, id, fields);
  const marked = new Set(v.deepen?.[id] ?? []);
  const pi = Math.min(partAt[id] ?? 0, parts.length - 1);
  const part = parts[pi];
  const setPart = (n: number) => setPartAt((m) => ({ ...m, [id]: n }));
  const bi = order.indexOf(id);
  const nextBlock = order[bi + 1];
  const mark = (key: string, on: boolean) => {
    const now = new Set(v.deepen?.[id] ?? []);
    if (on) now.add(key);
    else now.delete(key);
    onChange({ ...v, deepen: { ...(v.deepen ?? {}), [id]: [...now] } });
  };
  const written = (p: DevelopPart) => p.fields.some((k) => !!f[k]?.trim());
  // Set aside (note #399): a line comes off the block but stays in prep, ready to put back.
  const aside: Aside = {
    list: (field) => v.aside?.[`${id}.${field}`] ?? [],
    set: (field, list) => {
      const next = { ...(v.aside ?? {}) };
      if (list.length) next[`${id}.${field}`] = list.slice(0, 20);
      else delete next[`${id}.${field}`];
      onChange({ ...v, aside: next });
    },
  };
  // Handout drafts (card #451): one per type, kept in prep until saved onto the block.
  const dkey = (type: string) => `${id}.${type || "own"}`;
  const drafts: Drafts = {
    get: (type) => v.handoutDrafts?.[dkey(type)],
    current: () => {
      const c = v.handoutDrafts?.[`${id}.current`];
      return c && c !== "own" ? c : "";
    },
    // Merged into the latest blocks, so a late AI answer never rolls back other prep changes.
    set: (put, current) =>
      onChange((was) => {
        const next = { ...(was.handoutDrafts ?? {}) };
        for (const [type, text] of put)
          if (text) next[dkey(type)] = text;
          else delete next[dkey(type)];
        next[`${id}.current`] = current || "own";
        return JSON.stringify(next) === JSON.stringify(was.handoutDrafts ?? {}) ? was : { ...was, handoutDrafts: next };
      }),
  };
  const skipped = !written(part) && marked.has(part.key);
  const slotName = (i: number) => (i === 0 ? "Strong start" : `Block ${i + 1}`);
  const m = blockMeta(b);
  const known = (except: string[]): Record<string, string> => ({
    ...context,
    ...Object.fromEntries(
      DEEPEN_FIELDS.filter((x) => !except.includes(x.key) && f[x.key]?.trim()).map((x) => [x.label, x.key === "scene" ? sceneText(readScene(f[x.key])).slice(0, 2000) : f[x.key]] as const),
    ),
  });
  const aiFor = (key: string, label: string, hint: string, secret = false, long = true) => ({
    worldId: ai?.worldId ?? worldId,
    campaignId: ai?.campaignId,
    kind: `Block: ${[m.kind, m.job].filter(Boolean).join(" · ") || "scene"} (${slotName(bi)} tonight)`,
    name: b.name,
    summary: b.summary,
    known: known(part.fields),
    ask: [{ key, label, hint, secret, long }],
  });

  // Plan every reward (note #399): all slots in one call, from everything written on the block so far.
  const rewardsInput = () => ({
    ...aiFor("reward", "", ""),
    known: known([]),
    ask: REWARD_SLOTS.map((sl) => ({
      key: sl.key,
      label: `Rewards: ${sl.key.toLowerCase()}`,
      hint: `0 to 3 rewards for this slot (${sl.hint}), one per line, only what fits this block and the story so far; none if the slot doesn't fit. Each line: the reward, sized for the party, then " | Found: " where in this scene they get it, then " | Else: " one or two other places it could turn up if they miss it.`,
      secret: false,
      long: true,
    })),
    count: 1 as const,
  });
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <label className="flex min-w-0 flex-1 items-center gap-2 text-sm">
          <span className="shrink-0 font-medium">Block</span>
          <select value={id} onChange={(e) => setCur(e.target.value)} aria-label="Block to develop" className={`${select} w-full min-w-0 flex-1 sm:max-w-md`}>
            {order.map((x, i) => {
              const dd = deepenDone({ blocks: v }, x, fields);
              return (
                <option key={x} value={x}>
                  {`${slotName(i)}: ${byId.get(x)!.name} (${dd.done.length}/${dd.total})`}
                </option>
              );
            })}
          </select>
        </label>
        {b.href && (
          <Link href={b.href} className="text-sm font-medium text-accent underline-offset-2 hover:underline">
            Open the whole block
          </Link>
        )}
      </div>

      <section aria-label={`Develop ${b.name}`} className="flex flex-col gap-3 rounded-lg border border-border p-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div className="min-w-0">
            <p className="truncate font-semibold">{b.name}</p>
            <p className="truncate text-xs text-muted">{[m.kind, m.job].filter(Boolean).join(" · ") || "Block"}</p>
          </div>
          {/* Parts by name, so any part (Handout or puzzle, Foes…) is one pick away; the bar below shows progress. */}
          <div className="flex items-center gap-2">
            <select value={pi} onChange={(e) => setPart(Number(e.target.value))} aria-label="Part" className={`${select} h-9 max-w-56 sm:text-sm`}>
              {parts.map((p, i) => (
                <option key={p.key} value={i}>
                  {`${i + 1}. ${p.label}${d.done.includes(p.key) ? " ✓" : ""}`}
                </option>
              ))}
            </select>
            <span className={`text-xs font-medium tabular-nums ${d.done.length === d.total ? "text-good" : "text-muted"}`} aria-label={`${d.done.length} of ${d.total} parts done`}>
              {d.done.length === d.total ? "✓ Developed" : `${d.done.length}/${d.total} done`}
            </span>
          </div>
        </div>
        <ol aria-label="Parts" className="flex gap-1">
          {parts.map((p, i) => {
            const done = d.done.includes(p.key);
            return (
              <li key={p.key} className="flex-1">
                <button type="button" onClick={() => setPart(i)} aria-current={i === pi ? "step" : undefined} aria-label={`${p.label}, ${done ? "done" : "not done"}`} title={p.label} className="flex h-6 w-full items-center">
                  <span className={`block h-1.5 w-full rounded-full ${done ? "bg-accent" : "bg-border"} ${i === pi ? "outline-2 outline-offset-2 outline-accent" : ""}`} />
                </button>
              </li>
            );
          })}
        </ol>

        <div className="flex flex-col gap-1">
          <h4 className="text-base font-semibold">{part.label}</h4>
          <p className="text-xs text-muted">{part.hint}</p>
        </div>

        {skipped ? (
          <p className="rounded-md bg-surface-2 px-3 py-2 text-sm text-muted">Skipped for tonight.</p>
        ) : (
          <PartBody key={`${id}-${part.key}`} part={part} f={f} save={(k, t) => onField(id, k, t)} worldId={worldId} index={index} blockName={b.name} ai={ai} suggest={suggest} aiFor={aiFor} secrets={secrets} aside={aside} drafts={drafts} people={people} rewardsInput={rewardsInput} sceneDraft={sceneDraft} />
        )}

        <div className="flex flex-wrap items-center gap-2 border-t border-border pt-3">
          {pi > 0 && (
            <button type="button" onClick={() => setPart(pi - 1)} className={buttonQuiet}>
              ← {parts[pi - 1].label}
            </button>
          )}
          <span className="ml-auto flex flex-wrap items-center gap-2">
            {!written(part) && (
              <button type="button" onClick={() => mark(part.key, !skipped)} className="min-h-9 rounded-md px-2 text-sm text-muted hover:text-text hover:underline">
                {skipped ? "Undo skip" : "Skip"}
              </button>
            )}
            {pi < parts.length - 1 ? (
              <button type="button" onClick={() => setPart(pi + 1)} className="min-h-9 rounded-md bg-accent px-3 text-sm font-medium text-accent-text hover:opacity-90">
                Next: {parts[pi + 1].label} →
              </button>
            ) : nextBlock ? (
              <button type="button" onClick={() => setCur(nextBlock)} className="min-h-9 rounded-md bg-accent px-3 text-sm font-medium text-accent-text hover:opacity-90">
                Next block: {byId.get(nextBlock)!.name} →
              </button>
            ) : null}
          </span>
        </div>
      </section>
    </div>
  );
}

type PeopleCtx = { npcs?: NpcOption[]; ai?: NpcCardAiCall; aiWhy?: string };
type Aside = { list: (field: string) => string[]; set: (field: string, list: string[]) => void };
/** This block's unsaved handout drafts, one per type (card #451). `current` is the type last open. */
type Drafts = { get: (type: string) => string | undefined; current: () => string; set: (put: [type: string, text: string | null][], current: string) => void };
type RewardsInput = () => Parameters<FieldAiCall>[0];

type AiFor = (key: string, label: string, hint: string, secret?: boolean, long?: boolean) => ReturnType<NonNullable<Parameters<typeof useFieldAi>[0]["input"]>>;

function PartBody({
  part,
  f,
  save,
  worldId,
  index,
  blockName,
  ai,
  suggest,
  aiFor,
  secrets,
  aside,
  drafts,
  people,
  rewardsInput,
  sceneDraft,
}: {
  part: DevelopPart;
  f: Record<string, string>;
  save: (key: string, text: string) => void;
  worldId: string;
  index: SearchEntry[];
  blockName: string;
  ai: AiCtx;
  suggest: FieldAiCall;
  aiFor: AiFor;
  secrets: string[];
  aside: Aside;
  drafts: Drafts;
  people?: PeopleCtx;
  rewardsInput: RewardsInput;
  sceneDraft: typeof draftScene;
}) {
  if (part.key === "sections")
    return (
      <ScenePart
        value={f.scene}
        onSave={(t) => save("scene", t)}
        index={index}
        blockName={blockName}
        draft={ai ? sceneDraft : undefined}
        draftInput={() => {
          const a = aiFor("scene", "Sections and map", "");
          return { worldId: a.worldId, campaignId: a.campaignId, name: a.name, summary: a.summary, known: a.known, people: index.filter((e) => e.type === "npc").map((e) => e.name).slice(0, 80) };
        }}
      />
    );
  if (part.key === "look_closer") return <LookCloser text={f.look_closer} onSave={(t) => save("look_closer", t)} ai={ai} suggest={suggest} aiFor={aiFor} blockName={blockName} aside={aside} />;
  if (part.key === "handout") return <HandoutPart text={f.handout} onSave={(t) => save("handout", t)} drafts={drafts} ai={ai} suggest={suggest} aiFor={aiFor} blockName={blockName} />;
  if (part.key === "people")
    return (
      <PeoplePart f={f} save={save} people={people}>
        {(gen) =>
          part.fields.map((k) => (
            <TextPart key={`${k}-${gen}`} k={k} sub value={f[k] ?? ""} onSave={(t) => save(k, t)} worldId={worldId} index={index} blockName={blockName} ai={ai} suggest={suggest} aiFor={aiFor} picks={[]} />
          ))
        }
      </PeoplePart>
    );
  if (part.key === "rewards") return <Rewards text={f.reward} onSave={(t) => save("reward", t)} ai={ai} suggest={suggest} aiFor={aiFor} aside={aside} rewardsInput={rewardsInput} />;
  return (
    <div className="flex flex-col gap-3">
      {part.fields.map((k) => (
        <TextPart key={k} k={k} sub={part.fields.length > 1} value={f[k] ?? ""} onSave={(t) => save(k, t)} worldId={worldId} index={index} blockName={blockName} ai={ai} suggest={suggest} aiFor={aiFor} picks={k === "secret" ? secrets : []} />
      ))}
    </div>
  );
}

function TextPart({
  k,
  sub,
  value,
  onSave,
  worldId,
  index,
  blockName,
  ai,
  suggest,
  aiFor,
  picks,
}: {
  k: string;
  sub: boolean;
  value: string;
  onSave: (t: string) => void;
  worldId: string;
  index: SearchEntry[];
  blockName: string;
  ai: AiCtx;
  suggest: FieldAiCall;
  aiFor: AiFor;
  picks: string[];
}) {
  const def = fieldDef(k);
  const { draft, setDraft, flush } = useSavedDraft(value, onSave);
  const fill = useFieldAi({
    label: def.label,
    cta: "Suggest 3",
    call: suggest,
    onPick: (t) => {
      setDraft(t);
      onSave(t);
    },
    input: () => aiFor(k, def.label, def.hint, k === "secret"),
  });
  const add = (t: string) => {
    const next = draft.trim() ? `${draft.trim()}\n${t}` : t;
    setDraft(next);
    onSave(next);
  };
  return (
    <div className="flex flex-col gap-1.5" onBlur={(e) => !e.currentTarget.contains(e.relatedTarget as Node | null) && flush()}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        {sub ? <p className="text-sm font-medium">{def.label}</p> : <span />}
        {ai && fill.wide}
      </div>
      {fill.list}
      <MentionTextarea value={draft} onChange={setDraft} index={index} worldId={worldId} label={`${def.label}, ${blockName}`} rows={draft.length > 160 ? 6 : 4} placeholder={def.hint} className="text-sm" />
      {picks.length > 0 && (
        <div role="group" aria-label="From your secrets" className="flex flex-col gap-1">
          <p className="text-xs font-semibold text-muted">From your secrets</p>
          {picks
            .filter((p) => !draft.includes(p))
            .slice(0, 5)
            .map((p) => (
              <button key={p} type="button" onClick={() => add(p)} className="rounded-md border border-border px-3 py-1.5 text-left text-sm hover:border-accent hover:bg-surface-2">
                {p}
              </button>
            ))}
        </div>
      )}
    </div>
  );
}

/**
 * Saved lines (note #399): each can be edited in place or set aside. Set-aside lines leave the block
 * but stay listed underneath, to put back or delete for good.
 */
function LineList({
  items,
  label,
  onChange,
  aside,
  onAside,
  render,
}: {
  items: string[];
  label: string;
  onChange: (next: string[]) => void;
  /** Lines set aside from this list, shown underneath. */
  aside?: string[];
  onAside?: (next: string[]) => void;
  render?: (t: string) => React.ReactNode;
}) {
  const [editing, setEditing] = useState<number | null>(null);
  const [draft, setDraft] = useState("");
  const parked = aside ?? [];
  const icon = "grid size-8 shrink-0 place-items-center rounded-md text-muted hover:bg-surface-2 hover:text-text";
  const save = (i: number) => {
    const t = draft.replace(/\n+/g, " ").trim();
    onChange(t ? items.map((x, j) => (j === i ? t : x)) : items.filter((_, j) => j !== i));
    setEditing(null);
  };
  return (
    <>
      {items.length > 0 && (
        <ul aria-label={label} className="flex flex-col divide-y divide-border rounded-md border border-border">
          {items.map((t, i) =>
            editing === i ? (
              <li key={`${i}-edit`} className="flex flex-wrap items-center gap-2 px-2 py-1.5">
                <input
                  autoFocus
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      save(i);
                    }
                    if (e.key === "Escape") setEditing(null);
                  }}
                  aria-label={`Edit: ${t}`}
                  maxLength={1000}
                  className={`${inputCls} min-w-0 flex-1 basis-56`}
                />
                <button type="button" onClick={() => save(i)} className="min-h-9 rounded-md bg-accent px-3 text-sm font-medium text-accent-text">
                  Save
                </button>
                <button type="button" onClick={() => setEditing(null)} className="min-h-9 px-2 text-sm text-muted hover:underline">
                  Cancel
                </button>
              </li>
            ) : (
              <li key={`${i}-${t}`} className="flex items-start gap-1 px-3 py-1.5 text-sm">
                <span className="min-w-0 flex-1 py-1">{render ? render(t) : t}</span>
                <button type="button" onClick={() => (setDraft(t), setEditing(i))} aria-label={`Edit: ${t}`} title="Edit" className={icon}>
                  ✎
                </button>
                {onAside ? (
                  <button type="button" onClick={() => (onChange(items.filter((_, j) => j !== i)), onAside([t, ...parked]))} aria-label={`Set aside: ${t}`} title="Set aside (keeps it below)" className={icon}>
                    ✕
                  </button>
                ) : (
                  <button type="button" onClick={() => onChange(items.filter((_, j) => j !== i))} aria-label={`Remove: ${t}`} title="Remove" className={icon}>
                    ✕
                  </button>
                )}
              </li>
            ),
          )}
        </ul>
      )}
      {onAside && parked.length > 0 && (
        <details className="rounded-md border border-dashed border-border px-3 py-1.5 text-sm">
          <summary className="min-h-8 cursor-pointer py-1 text-muted">Set aside ({parked.length})</summary>
          <ul aria-label={`Set aside from ${label}`} className="flex flex-col gap-1 pb-1">
            {parked.map((t, i) => (
              <li key={`${i}-${t}`} className="flex flex-wrap items-start gap-1">
                <span className="min-w-0 flex-1 basis-56 py-1 text-muted">{render ? render(t) : t}</span>
                <button type="button" onClick={() => (onAside(parked.filter((_, j) => j !== i)), onChange([...items, t]))} aria-label={`Put back: ${t}`} className="min-h-8 rounded-md px-2 text-xs font-medium text-accent hover:bg-surface-2">
                  Put back
                </button>
                <button type="button" onClick={() => onAside(parked.filter((_, j) => j !== i))} aria-label={`Delete for good: ${t}`} className="min-h-8 rounded-md px-2 text-xs text-muted hover:bg-surface-2 hover:text-bad">
                  Delete
                </button>
              </li>
            ))}
          </ul>
        </details>
      )}
    </>
  );
}

/** Look closer: details a check can find, each "Check DC n: what they find". */
function LookCloser({ text, onSave, ai, suggest, aiFor, blockName, aside }: { text?: string; onSave: (t: string) => void; ai: AiCtx; suggest: FieldAiCall; aiFor: AiFor; blockName: string; aside: Aside }) {
  const items = lines(text);
  const [check, setCheck] = useState(CHECKS[0]);
  const [dc, setDc] = useState(13);
  const [what, setWhat] = useState("");
  const set = (next: string[]) => onSave(next.join("\n"));
  const fill = useFieldAi({
    label: "Look closer",
    cta: "Suggest 3",
    keepOpen: true,
    call: suggest,
    onPick: (t) => set([...items, t.replace(/\n+/g, " ")]),
    input: () => aiFor("look_closer", "Look closer: one detail", `ONE detail a check can find here, as "Check DC n: what they find". Checks: ${CHECKS.join(", ")}. DC 10 easy, 13 medium, 15 hard, 20 very hard. Make it point at a secret, a clue or a reward.`, true, false),
  });
  return (
    <div className="flex flex-col gap-2">
      {ai && <div className="flex justify-end">{fill.wide}</div>}
      {fill.list}
      <LineList
        items={items}
        label={`Details in ${blockName}`}
        onChange={set}
        aside={aside.list("look_closer")}
        onAside={(l) => aside.set("look_closer", l)}
        render={(t) => {
          const p = readDetail(t);
          return p ? (
            <>
              <span className="mr-1.5 rounded-full bg-surface-2 px-2 py-0.5 text-xs font-medium whitespace-nowrap">
                {p.check} DC {p.dc}
              </span>
              {p.text}
            </>
          ) : (
            t
          );
        }}
      />
      <form
        aria-label="Add a detail"
        className="grid grid-cols-[minmax(0,1fr)_5rem] gap-2 sm:grid-cols-[9.5rem_4.5rem_minmax(0,1fr)_auto]"
        onSubmit={(e) => {
          e.preventDefault();
          if (!what.trim()) return;
          set([...items, `${check} DC ${dc}: ${what.trim()}`]);
          setWhat("");
        }}
      >
        <select value={check} onChange={(e) => setCheck(e.target.value)} aria-label="Check" className={select}>
          {CHECKS.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
        <input type="number" min={5} max={30} value={dc} onChange={(e) => setDc(Number(e.target.value) || 10)} aria-label="DC" className={inputCls} />
        <input value={what} onChange={(e) => setWhat(e.target.value)} aria-label="What they find" placeholder="What they find" className={`${inputCls} col-span-2 sm:col-span-1`} />
        <button className={`${buttonQuiet} col-span-2 sm:col-span-1`}>＋ Add a detail</button>
      </form>
    </div>
  );
}

/** Rewards in four slots, any number in each, plus one button that plans them all for the block. */
function Rewards({ text, onSave, ai, suggest, aiFor, aside, rewardsInput }: { text?: string; onSave: (t: string) => void; ai: AiCtx; suggest: FieldAiCall; aiFor: AiFor; aside: Aside; rewardsInput: RewardsInput }) {
  const slots = rewardSlots(text);
  const set = (key: string, list: string[]) => onSave(joinRewards({ ...slots, [key]: list }));
  // Set-aside rewards keep their slot ("Hidden: …") so Put back lands in the right place.
  const parked = rewardSlots(aside.list("reward").join("\n"));
  const setParked = (key: string, list: string[]) => aside.set("reward", joinRewards({ ...parked, [key]: list }).split("\n").filter(Boolean));
  const [plan, setPlan] = useState<Record<string, string[]> | null>(null);
  const [error, setError] = useState("");
  const [busy, start] = useTransition();
  const ask = () => {
    setError("");
    start(async () => {
      const r = await suggest(rewardsInput()).catch(() => ({ ok: false as const, error: "Couldn't reach the AI. Try again." }));
      if (!r.ok) return setError(r.error);
      const out: Record<string, string[]> = {};
      for (const sl of REWARD_SLOTS) out[sl.key] = (r.options[sl.key] ?? []).flatMap((x) => x.split("\n")).map((x) => x.replace(/^\s*[-*•\d.]+\s+/, "").trim()).filter((x) => x && !/^none\.?$/i.test(x)).slice(0, 3);
      setPlan(out);
    });
  };
  const add = (key: string, line: string) => {
    set(key, [...slots[key], line]);
    setPlan((p) => p && { ...p, [key]: p[key].filter((x) => x !== line) });
  };
  const planned = plan ? REWARD_SLOTS.filter((sl) => plan[sl.key]?.length) : [];
  return (
    <div className="flex flex-col gap-3">
      {ai && (
        <div className="flex flex-col gap-2 rounded-md bg-surface-2 p-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="min-w-0 flex-1 basis-56 text-xs text-muted">Plan every reward for this block from what you wrote so far: what it is, where they find it, and where else it can turn up.</p>
            <button type="button" onClick={ask} disabled={busy} aria-busy={busy} className="inline-flex min-h-9 items-center gap-1.5 rounded-md border border-border bg-surface px-3 text-sm font-medium text-accent hover:border-accent disabled:opacity-60">
              <QuillIcon size={14} className={busy ? "animate-pulse" : ""} />
              {busy ? "Thinking… (about 15 seconds)" : plan ? "Plan again" : "Plan every reward"}
            </button>
          </div>
          {error && (
            <p role="alert" className="text-sm text-bad">
              {error}
            </p>
          )}
          {plan && !busy && (
            <div role="group" aria-label="Planned rewards" className="flex flex-col gap-2">
              {planned.length === 0 && <p className="text-sm text-muted">Nothing left to add. Plan again for new ideas.</p>}
              {planned.map((sl) => (
                <div key={sl.key} className="flex flex-col gap-1">
                  <p className="text-xs font-semibold">{sl.key}</p>
                  {plan[sl.key].map((line) => (
                    <div key={line} className="flex flex-wrap items-start gap-2 rounded-md border border-border bg-surface px-3 py-1.5 text-sm">
                      <RewardLine text={line} />
                      <button type="button" onClick={() => add(sl.key, line)} aria-label={`Add: ${line}`} className="min-h-8 shrink-0 rounded-md px-2 text-xs font-medium text-accent hover:bg-surface-2">
                        Add
                      </button>
                    </div>
                  ))}
                </div>
              ))}
              {planned.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    onSave(joinRewards(Object.fromEntries([...REWARD_SLOTS.map((sl) => [sl.key, [...slots[sl.key], ...(plan[sl.key] ?? [])]]), ["Other", slots.Other]])));
                    setPlan(null);
                  }}
                  className="min-h-9 self-start rounded-md bg-accent px-3 text-sm font-medium text-accent-text hover:opacity-90"
                >
                  Add all
                </button>
              )}
            </div>
          )}
        </div>
      )}
      {REWARD_SLOTS.map((s) => (
        <RewardSlot key={s.key} slot={s} items={slots[s.key]} onSet={(list) => set(s.key, list)} parked={parked[s.key]} onPark={(list) => setParked(s.key, list)} ai={ai} suggest={suggest} aiFor={aiFor} />
      ))}
      {(slots.Other.length > 0 || parked.Other.length > 0) && <LineList items={slots.Other} label="Other rewards" onChange={(l) => set("Other", l)} aside={parked.Other} onAside={(l) => setParked("Other", l)} />}
    </div>
  );
}

/** "Reward | Found: … | Else: …" as the reward with its places underneath. */
function RewardLine({ text }: { text: string }) {
  const [what, ...rest] = text.split(/\s*\|\s*/);
  return (
    <span className="min-w-0 flex-1 basis-56">
      {what}
      {rest.map((r) => (
        <span key={r} className="block text-xs text-muted">
          {r}
        </span>
      ))}
    </span>
  );
}

function RewardSlot({
  slot,
  items,
  onSet,
  parked,
  onPark,
  ai,
  suggest,
  aiFor,
}: {
  slot: (typeof REWARD_SLOTS)[number];
  items: string[];
  onSet: (l: string[]) => void;
  parked: string[];
  onPark: (l: string[]) => void;
  ai: AiCtx;
  suggest: FieldAiCall;
  aiFor: AiFor;
}) {
  const [t, setT] = useState("");
  const fill = useFieldAi({
    label: slot.key,
    cta: "Suggest 3",
    keepOpen: true,
    call: suggest,
    onPick: (x) => onSet([...items, x.replace(/\n+/g, " ")]),
    input: () => aiFor("reward", `Reward: ${slot.key.toLowerCase()}`, `ONE reward for this slot (${slot.hint}). It must fit the story and this block; name items, coin or favors concretely, sized for the party's level. No slot label.`, false, false),
  });
  return (
    <section aria-label={slot.key} className="flex flex-col gap-1.5 rounded-md border border-border p-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <h5 className="text-sm font-semibold">{slot.key}</h5>
          <p className="text-xs text-muted">{slot.hint}</p>
        </div>
        {ai && fill.icon}
      </div>
      {fill.list}
      <LineList items={items} label={`${slot.key} rewards`} onChange={onSet} aside={parked} onAside={onPark} render={(t) => <RewardLine text={t} />} />
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (!t.trim()) return;
          onSet([...items, t.trim()]);
          setT("");
        }}
      >
        <input value={t} onChange={(e) => setT(e.target.value)} aria-label={`Add a reward: ${slot.key}`} placeholder="Add a reward" className={`${inputCls} min-w-0 flex-1`} />
        <button className={buttonQuiet}>Add</button>
      </form>
    </section>
  );
}

/**
 * Handout or puzzle (Carter's pick B): pick a proven type, reskin it to this block, then edit.
 * Card #451: each type keeps its own draft (switching type starts that type empty; switching back
 * brings yours back), and Save adds it to the block, so one block can hold several.
 */
function HandoutPart({ text, onSave, drafts, ai, suggest, aiFor, blockName }: { text?: string; onSave: (t: string) => void; drafts: Drafts; ai: AiCtx; suggest: FieldAiCall; aiFor: AiFor; blockName: string }) {
  const saved = readHandouts(text);
  const draftFor = (type: string): HandoutPlan => {
    const raw = drafts.get(type);
    return raw ? { ...readHandout(raw), type } : handoutFor(type);
  };
  const [h, setH] = useState<HandoutPlan>(() => draftFor(drafts.current()));
  // Editing a saved one: its index. Edits to a saved handout save straight onto the block.
  const [editing, setEditing] = useState<number | null>(null);
  const [busy, start] = useTransition();
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const t = PUZZLE_TYPES.find((x) => x.key === h.type);
  const puzzle = t?.kind === "Puzzle";
  const blank = handoutBlank(h);

  /** The whole field must fit the block's limit; otherwise nothing is saved and the draft stays. */
  const fits = (list: HandoutPlan[]) => {
    if (writeHandouts(list).length <= HANDOUTS_MAX) return true;
    setError("That's more than one block's handouts can hold. Shorten one, or remove one you don't need.");
    return false;
  };
  /** Keep what's in the editor: as this type's draft, or on the saved handout being edited. */
  /** False when a saved handout's edits don't fit on the block: nothing is written and the editor stays put. */
  const keep = (next: HandoutPlan, at = editing): boolean => {
    if (at !== null) {
      const list = saved.map((x, i) => (i === at ? next : x));
      if (writeHandouts(list) === (text ?? "").trim()) return true;
      if (!fits(list)) return false;
      onSave(writeHandouts(list));
      return true;
    }
    drafts.set([[next.type, handoutBlank(next) ? null : writeHandout(next)]], next.type);
    return true;
  };
  const live = useRef({ h, editing });
  useEffect(() => {
    live.current = { h, editing };
  });
  const keepRef = useRef(keep);
  const draftRef = useRef(draftFor);
  const draftsLive = useRef(drafts);
  useEffect(() => {
    keepRef.current = keep;
    draftRef.current = draftFor;
    draftsLive.current = drafts;
  });
  // Leaving the part: edits that no longer fit on the block become that type's draft, so they aren't lost.
  useEffect(
    () => () => {
      const { h: last, editing: at } = live.current;
      if (!keepRef.current(last, at)) draftsLive.current.set([[last.type, writeHandout(last)]], last.type);
    },
    [],
  );
  const set = (patch: Partial<HandoutPlan>) => (setH((x) => ({ ...x, ...patch })), setNote(""));

  const pickType = (type: string) => {
    // One write: this type's draft is kept, and the new type opens on its own draft (or empty).
    drafts.set([[h.type, handoutBlank(h) ? null : writeHandout(h)]], type);
    setH(draftFor(type));
    setError("");
    setNote("");
  };
  const saveNew = () => {
    if (blank || !fits([...saved, h])) return;
    setError("");
    onSave(writeHandouts([...saved, h]));
    drafts.set([[h.type, null]], h.type);
    setH(handoutFor(h.type));
    setNote(`Saved as handout ${saved.length + 1}. This one is empty for your next.`);
  };
  const edit = (i: number) => {
    if (!keep(h)) return;
    setEditing(i);
    setH(saved[i]);
    setError("");
    setNote("");
  };
  const doneEditing = () => {
    if (!keep(h)) return;
    setEditing(null);
    setH(draftFor(drafts.current()));
    setNote("Saved.");
  };
  const remove = (i: number) => {
    // A reskin still writing is for the handout as it was; a removal would shift which one it lands on.
    if (busy) return;
    onSave(writeHandouts(saved.filter((_, j) => j !== i)));
    if (editing === i) {
      setEditing(null);
      setH(draftFor(drafts.current()));
    } else if (editing !== null && i < editing) setEditing(editing - 1);
    setNote("");
  };

  const reskin = () => {
    if (!t) return;
    setError("");
    const base = aiFor("text", "", "");
    const ask = puzzle
      ? [
          { key: "text", label: `${t.label} puzzle, as the players meet it here`, hint: `${t.blurb} Two to four sentences, using this block's place, people and secret.`, secret: false, long: true },
          { key: "solution", label: "Solution", hint: "The answer or the right steps, in one or two lines.", secret: true, long: false },
          { key: "hint1", label: "Hint 1 (gentle)", hint: "A nudge that points at where to look.", secret: true, long: false },
          { key: "hint2", label: "Hint 2 (clear)", hint: "Gives away half of it.", secret: true, long: false },
          { key: "hint3", label: "Hint 3 (all but the answer)", hint: "Almost tells them.", secret: true, long: false },
        ]
      : [
          { key: "text", label: `${t.label}: the handout's own words`, hint: `${t.blurb} Write it in the writer's voice, 40-120 words, as the players read it. It must carry one clue or secret from this block.`, secret: false, long: true },
          { key: "from", label: "From", hint: t.voice ?? "Who wrote it", secret: false, long: false },
          { key: "reveal", label: "Revealed when", hint: "How the players earn it in this block.", secret: true, long: false },
        ];
    const at = editing;
    start(async () => {
      const r = await suggest({ ...base, ask, count: 1, previous: [] }).catch(() => ({ ok: false as const, error: "Couldn't reach the AI. Try again." }));
      if (!r.ok) return setError(r.error);
      const o = (k: string) => r.options[k]?.[0] ?? "";
      const cur = live.current.h;
      // The DM may have switched type while the AI wrote: the answer goes to the type it was asked for.
      const into = cur.type === h.type && live.current.editing === at ? cur : at === null ? draftRef.current(h.type) : h;
      const next: HandoutPlan = puzzle
        ? { ...into, text: o("text") || into.text, solution: o("solution") || into.solution, hints: [o("hint1") || into.hints[0], o("hint2") || into.hints[1], o("hint3") || into.hints[2]] }
        : { ...into, text: o("text") || into.text, from: o("from") || into.from, reveal: o("reveal") || into.reveal };
      if (into === cur) setH(next);
      keepRef.current(next, at);
    });
  };
  const field = (label: string, value: string, on: (v: string) => void, rows = 0) => (
    <label className="flex flex-col gap-1 text-sm">
      <span className="font-medium">{label}</span>
      {rows ? <textarea value={value} onChange={(e) => on(e.target.value)} rows={rows} className={`${inputCls} h-auto py-2`} /> : <input value={value} onChange={(e) => on(e.target.value)} className={inputCls} />}
    </label>
  );
  return (
    <div className="flex flex-col gap-4">
      {saved.length > 0 && (
        <section aria-labelledby="handouts-saved-h" className="flex flex-col gap-2">
          <h5 id="handouts-saved-h" className="text-sm font-semibold">
            Saved on this block ({saved.length})
          </h5>
          <ol aria-label="Saved handouts and puzzles" className="flex flex-col gap-1.5">
            {saved.map((x, i) => {
              const l = handoutLabel(x);
              const on = editing === i;
              return (
                <li key={i} className={`flex flex-wrap items-start gap-x-2 rounded-md border px-3 py-2 text-sm ${on ? "border-accent bg-accent-soft" : "border-border bg-surface"}`}>
                  <span className="min-w-0 basis-full sm:basis-0 sm:flex-1">
                    <span className="block text-xs font-medium text-muted">
                      {i + 1} · {l.kind}
                      {on && " · editing"}
                    </span>
                    <span className="block break-words">{l.text}</span>
                  </span>
                  {!on && (
                    <button type="button" onClick={() => edit(i)} disabled={busy} aria-label={`Edit handout ${i + 1}`} className="-ml-2 min-h-9 shrink-0 rounded-md px-2 disabled:opacity-50 sm:ml-0 text-sm font-medium text-accent hover:underline">
                      Edit
                    </button>
                  )}
                  <button type="button" onClick={() => remove(i)} disabled={busy} aria-label={`Remove handout ${i + 1}`} className="min-h-9 shrink-0 rounded-md px-2 disabled:opacity-50 text-sm text-muted hover:text-bad hover:underline">
                    Remove
                  </button>
                </li>
              );
            })}
          </ol>
        </section>
      )}

      <section aria-label={editing === null ? "New handout or puzzle" : `Editing handout ${editing + 1}`} className="flex flex-col gap-3" onBlur={(e) => !e.currentTarget.contains(e.relatedTarget as Node | null) && keep(h)}>
        {saved.length > 0 && <h5 className="text-sm font-semibold">{editing === null ? "Add another" : `Editing handout ${editing + 1}`}</h5>}
        <div className="flex flex-col gap-1">
          <label htmlFor="handout-type" className="text-sm font-medium">
            Type
          </label>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <select id="handout-type" value={h.type} disabled={editing !== null} onChange={(e) => pickType(e.target.value)} aria-label="Puzzle or handout type" className={`${select} min-w-0 flex-1 disabled:opacity-70`}>
              <option value="">Write it yourself</option>
              {(["Puzzle", "Handout"] as const).map((k) => (
                <optgroup key={k} label={k === "Puzzle" ? "Puzzles" : "Handouts"}>
                  {PUZZLE_TYPES.filter((x) => x.kind === k).map((x) => (
                    <option key={x.key} value={x.key}>
                      {x.label}
                      {editing === null && x.key !== h.type && drafts.get(x.key) ? " · draft" : ""}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
            {ai && t && (
              <button type="button" onClick={reskin} disabled={busy} aria-busy={busy} className="inline-flex min-h-11 shrink-0 items-center gap-1.5 self-start rounded-md border border-border bg-surface px-3 text-left text-sm font-medium text-accent hover:border-accent disabled:opacity-60 sm:min-h-10 sm:self-auto">
                <QuillIcon size={14} className={busy ? "animate-pulse" : ""} />
                {busy ? "Thinking…" : `Reskin for ${blockName}`}
              </button>
            )}
          </div>
          <p className="text-xs text-muted">{editing === null ? "Each type keeps what you wrote, so you can switch and come back." : "To change its type, start a new one and remove this one."}</p>
        </div>
        {t && <p className="text-xs text-muted">{t.blurb}</p>}
        {error && (
          <p role="alert" className="text-sm text-bad">
            {error}
          </p>
        )}
        {field(puzzle ? "The puzzle as they find it" : t ? "The handout's text" : "Handout or puzzle", h.text, (v) => set({ text: v }), 4)}
        {puzzle && (
          <>
            {field("Solution", h.solution, (v) => set({ solution: v }))}
            <fieldset className="flex flex-col gap-2">
              <legend className="mb-1 text-sm font-medium">Hint ladder</legend>
              {h.hints.map((x, i) => (
                <textarea key={i} rows={2} value={x} onChange={(e) => set({ hints: h.hints.map((y, j) => (j === i ? e.target.value : y)) as HandoutPlan["hints"] })} aria-label={`Hint ${i + 1}`} className={`${inputCls} h-auto py-2`} />
              ))}
            </fieldset>
            <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_7rem]">
              {field("If they fail", h.fail, (v) => set({ fail: v }), 3)}
              {field("Bypass, at a price", h.bypass, (v) => set({ bypass: v }), 3)}
              {field("Time cap", h.time, (v) => set({ time: v }))}
            </div>
          </>
        )}
        {t?.kind === "Handout" && (
          <div className="grid gap-3 sm:grid-cols-2">
            {field("From", h.from, (v) => set({ from: v }))}
            {field("Revealed when", h.reveal, (v) => set({ reveal: v }))}
          </div>
        )}
        <div className="flex flex-wrap items-center gap-2">
          {editing === null ? (
            <button type="button" onClick={saveNew} disabled={blank} className="min-h-10 rounded-md border border-accent bg-surface px-3 text-sm font-medium text-accent hover:bg-accent-soft disabled:cursor-not-allowed disabled:opacity-50">
              {saved.length ? "Save and add another" : "Save to this block"}
            </button>
          ) : (
            <button type="button" onClick={doneEditing} className="min-h-10 rounded-md border border-accent bg-surface px-3 text-sm font-medium text-accent hover:bg-accent-soft">
              Done editing
            </button>
          )}
          {note && (
            <span role="status" className="text-sm text-good">
              {note}
            </span>
          )}
        </div>
      </section>
    </div>
  );
}

/**
 * People (card #451, pick A): the two boxes, plus the NPC card maker. A card is a cheat sheet for
 * playing one person; saving it writes their line into Who's here and their lines into NPC lines,
 * so Run shows it with this block.
 */
function PeoplePart({ f, save, people, children }: { f: Record<string, string>; save: (key: string, text: string) => void; people?: PeopleCtx; children: (gen: number) => React.ReactNode }) {
  // Bumped when a card lands, so the two boxes show it.
  const [gen, setGen] = useState(0);
  return (
    <div className="flex flex-col gap-3">
      <p className="rounded-md border border-border bg-accent-soft px-3 py-2 text-sm">
        <b>An NPC card</b> is a cheat sheet for playing one person tonight: what they want, what gets a yes or a no, how they sound, and lines ready to say. Make one below and it fills these two boxes, so Run shows it with this block.
      </p>
      {children(gen)}
      {people?.npcs && (
        <NpcCardBuilder
          npcs={people.npcs}
          ai={people.ai}
          aiWhy={people.aiWhy}
          title="Make an NPC card"
          intro="Pick who's here, say what they want, and their lines draft themselves. Change anything."
          addLabel="Save card to this block"
          addedNote="Saved to this block"
          onAdd={(c) => {
            const r = cardOnBlock(c, { cast: f.cast, npc_lines: f.npc_lines });
            // Each box holds 4,000 characters on the block; keep the card on screen rather than lose it.
            if (r.cast.length > 4000 || r.npc_lines.length > 4000) return "This block's People boxes are full. Shorten or remove some lines above, then save the card again.";
            save("cast", r.cast);
            save("npc_lines", r.npc_lines);
            setGen((g) => g + 1);
          }}
        />
      )}
    </div>
  );
}
