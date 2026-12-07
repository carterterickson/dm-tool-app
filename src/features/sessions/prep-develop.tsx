"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { PrepBlock } from "@/features/blocks/catalog";
import { blockMeta } from "@/features/blocks/blocks-shelf";
import { useFieldAi } from "@/features/ai/field-ai";
import { suggestFields } from "@/features/ai/field-suggest";
import { MentionTextarea } from "@/features/lore/mention-textarea";
import type { SearchEntry } from "@/features/lore/search";
import { buttonQuiet, input as inputCls, select } from "@/components/ui/styles";
import { DEEPEN_FIELDS, deepenDone, partsFor, type BlockFieldMap, type DevelopPart, type PrepBlocks } from "./prep";
import { CHECKS, joinRewards, readDetail, REWARD_SLOTS, rewardSlots } from "./plan";
import type { AiCtx } from "./prep-plan";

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
  context = {},
  secrets = [],
}: {
  blocks: PrepBlock[];
  value?: PrepBlocks;
  onChange: (b: PrepBlocks) => void;
  fields: BlockFieldMap;
  onField: (blockId: string, key: string, text: string) => void;
  worldId: string;
  index: SearchEntry[];
  ai: AiCtx;
  suggest?: FieldAiCall;
  /** Tonight's context for the AI (spotlight moments, the strong start), label → text. */
  context?: Record<string, string>;
  /** Secrets from the prep notes, offered on the Secret part. */
  secrets?: string[];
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
  const skipped = !written(part) && marked.has(part.key);
  const slotName = (i: number) => (i === 0 ? "Strong start" : `Block ${i + 1}`);
  const m = blockMeta(b);
  const known = (except: string[]): Record<string, string> => ({
    ...context,
    ...Object.fromEntries(
      DEEPEN_FIELDS.filter((x) => !except.includes(x.key) && f[x.key]?.trim()).map((x) => [x.label, f[x.key]] as const),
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
          <span className={`text-xs font-medium tabular-nums ${d.done.length === d.total ? "text-good" : "text-muted"}`} aria-label={`${d.done.length} of ${d.total} parts done`}>
            {d.done.length === d.total ? "✓ Developed" : `Part ${pi + 1} of ${parts.length}`}
          </span>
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
          <PartBody key={`${id}-${part.key}`} part={part} f={f} save={(k, t) => onField(id, k, t)} worldId={worldId} index={index} blockName={b.name} ai={ai} suggest={suggest} aiFor={aiFor} secrets={secrets} />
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
}) {
  if (part.key === "look_closer") return <LookCloser text={f.look_closer} onSave={(t) => save("look_closer", t)} ai={ai} suggest={suggest} aiFor={aiFor} blockName={blockName} />;
  if (part.key === "rewards") return <Rewards text={f.reward} onSave={(t) => save("reward", t)} ai={ai} suggest={suggest} aiFor={aiFor} />;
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

/** A list of saved lines, each removable. */
function LineList({ items, label, onRemove, render }: { items: string[]; label: string; onRemove: (i: number) => void; render?: (t: string) => React.ReactNode }) {
  if (!items.length) return null;
  return (
    <ul aria-label={label} className="flex flex-col divide-y divide-border rounded-md border border-border">
      {items.map((t, i) => (
        <li key={`${i}-${t}`} className="flex items-start gap-2 px-3 py-1.5 text-sm">
          <span className="min-w-0 flex-1">{render ? render(t) : t}</span>
          <button type="button" onClick={() => onRemove(i)} aria-label={`Remove: ${t}`} className="grid size-8 shrink-0 place-items-center rounded-md text-muted hover:bg-surface-2">
            ✕
          </button>
        </li>
      ))}
    </ul>
  );
}

/** Look closer: details a check can find, each "Check DC n: what they find". */
function LookCloser({ text, onSave, ai, suggest, aiFor, blockName }: { text?: string; onSave: (t: string) => void; ai: AiCtx; suggest: FieldAiCall; aiFor: AiFor; blockName: string }) {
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
        onRemove={(i) => set(items.filter((_, j) => j !== i))}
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

/** Rewards in four slots, any number in each. */
function Rewards({ text, onSave, ai, suggest, aiFor }: { text?: string; onSave: (t: string) => void; ai: AiCtx; suggest: FieldAiCall; aiFor: AiFor }) {
  const slots = rewardSlots(text);
  const set = (key: string, list: string[]) => onSave(joinRewards({ ...slots, [key]: list }));
  return (
    <div className="flex flex-col gap-3">
      {REWARD_SLOTS.map((s) => (
        <RewardSlot key={s.key} slot={s} items={slots[s.key]} onSet={(list) => set(s.key, list)} ai={ai} suggest={suggest} aiFor={aiFor} />
      ))}
      {slots.Other.length > 0 && <LineList items={slots.Other} label="Other rewards" onRemove={(i) => set("Other", slots.Other.filter((_, j) => j !== i))} />}
    </div>
  );
}

function RewardSlot({ slot, items, onSet, ai, suggest, aiFor }: { slot: (typeof REWARD_SLOTS)[number]; items: string[]; onSet: (l: string[]) => void; ai: AiCtx; suggest: FieldAiCall; aiFor: AiFor }) {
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
      <LineList items={items} label={`${slot.key} rewards`} onRemove={(i) => onSet(items.filter((_, j) => j !== i))} />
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
