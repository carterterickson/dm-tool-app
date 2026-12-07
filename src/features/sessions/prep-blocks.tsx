"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { BLOCK_TYPES, blockJob, type PrepBlock } from "@/features/blocks/catalog";
import { Card, CardBody, CardFooter, CardHeader } from "@/components/ui/card-parts";
import { Badge } from "@/features/story/ui";
import { blockMeta, TypeBadge } from "@/features/blocks/blocks-shelf";
import { MentionTextarea } from "@/features/lore/mention-textarea";
import type { SearchEntry } from "@/features/lore/search";
import { buttonQuiet, input, select } from "@/components/ui/styles";
import { DEEPEN_FIELDS, deepenDone, MIN_BLOCKS, type BlockFieldMap, type PrepBlocks } from "./prep";
import { DEFAULT_HOURS, hm, minutesFor, PLAY_LENGTHS, recommendBlocks, sessionShape, type PlanContext } from "./plan";
import { IdeaRow } from "./prep-plan";

const EMPTY: PrepBlocks = { order: [], spares: [] };
const panel = "rounded-lg border border-border";

/** One chosen block as a row: badge, name, type and job, and its controls. */
function BlockRow({ b, label, children }: { b: PrepBlock; label?: string; children?: React.ReactNode }) {
  const m = blockMeta(b);
  return (
    <div className="flex items-center gap-3 px-3 py-2">
      <TypeBadge type={b.type} />
      <div className="min-w-0 flex-1">
        {label && <p className="text-[11px] font-semibold uppercase tracking-wide text-accent">{label}</p>}
        <p className="truncate text-sm font-semibold">{b.name}</p>
        <p className="truncate text-xs text-muted">{[m.kind, m.job].filter(Boolean).join(" · ") || "Block"}</p>
      </div>
      {children}
    </div>
  );
}

/** Search and type filter over the shelf; Add puts a block on the list. Long lists scroll inside the box. */
function AddFromShelf({ blocks, taken, onAdd, label, newHref, shelfHref }: { blocks: PrepBlock[]; taken: Set<string>; onAdd: (id: string) => void; label: string; newHref: string; shelfHref: string }) {
  const [q, setQ] = useState("");
  const [type, setType] = useState("");
  const left = useMemo(() => {
    const words = q.trim().toLowerCase();
    return blocks.filter((b) => !taken.has(b.id) && (!type || b.type === type) && (!words || `${b.name} ${b.summary}`.toLowerCase().includes(words)));
  }, [blocks, taken, q, type]);
  const types = BLOCK_TYPES.filter((t) => blocks.some((b) => b.type === t.key));
  return (
    <section aria-label={label} className={`${panel} flex flex-col gap-2 p-3`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="text-sm font-semibold">{label}</h4>
        <span className="flex gap-3 text-sm">
          <Link href={newHref} className="font-medium text-accent underline-offset-2 hover:underline">
            New block
          </Link>
          <Link href={shelfHref} className="font-medium text-accent underline-offset-2 hover:underline">
            Starter library
          </Link>
        </span>
      </div>
      {blocks.length === 0 ? (
        <p className="text-sm text-muted">No blocks in this world yet. Make one, or take one from the starter library.</p>
      ) : (
        <>
          <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_11rem]">
            <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find a block" aria-label="Find a block" className={input} />
            <select value={type} onChange={(e) => setType(e.target.value)} aria-label="Block type" className={select}>
              <option value="">All types</option>
              {types.map((t) => (
                <option key={t.key} value={t.key}>
                  {t.label}
                </option>
              ))}
            </select>
          </div>
          {left.length === 0 ? (
            <p className="text-sm text-muted">{taken.size && !q && !type ? "Every block is on the list." : "No blocks match."}</p>
          ) : (
            <ul className="flex max-h-72 flex-col divide-y divide-border overflow-y-auto rounded-md border border-border">
              {left.map((b) => (
                <li key={b.id}>
                  <BlockRow b={b}>
                    <button type="button" onClick={() => onAdd(b.id)} aria-label={`Add ${b.name}`} className={buttonQuiet}>
                      Add
                    </button>
                  </BlockRow>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </section>
  );
}

function move<T>(a: T[], i: number, j: number) {
  const next = [...a];
  [next[i], next[j]] = [next[j], next[i]];
  return next;
}

/**
 * Plan tonight (pick B, "session shape first"): how long we play sets the slots by job (strong
 * start, obstacle, reveal, showdown). The next open slot shows three blocks from the campaign,
 * each with why; the whole shelf stays below.
 */
export function TonightPicker({ blocks, value, onChange, newHref, shelfHref, ctx }: { blocks: PrepBlock[]; value?: PrepBlocks; onChange: (b: PrepBlocks) => void; newHref: string; shelfHref: string; ctx?: PlanContext }) {
  const v = value ?? EMPTY;
  const byId = new Map(blocks.map((b) => [b.id, b]));
  const order = v.order.filter((id) => byId.has(id));
  const set = (next: string[]) => onChange({ ...v, order: next, spares: v.spares.filter((s) => !next.includes(s)) });
  const hours = v.hours ?? DEFAULT_HOURS;
  const shape = sessionShape(hours);
  const planned = order.reduce((m, id) => m + minutesFor(byId.get(id)!.type), 0);
  const slots = Math.max(shape.jobs.length, order.length);
  const nextOpen = order.length < shape.jobs.length ? order.length : -1;
  const jobOf = (i: number) => (i < shape.jobs.length ? blockJob(shape.jobs[i])?.label : "Extra");
  const ideas = nextOpen >= 0 ? recommendBlocks(blocks, new Set([...order, ...v.spares]), shape.jobs[nextOpen], ctx ?? { threads: [], pcs: [], situations: [] }) : [];
  return (
    <div className="flex flex-col gap-3">
      <section aria-label="Tonight's blocks" className={`${panel} overflow-hidden`}>
        <div className="flex flex-col gap-1 border-b border-border bg-surface-2 px-3 py-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className="text-sm font-semibold">Tonight, in play order</h4>
            <label className="flex items-center gap-2 whitespace-nowrap text-sm">
              We play
              <select value={hours} onChange={(e) => onChange({ ...v, hours: Number(e.target.value) })} aria-label="How long we play" className={`${select} w-auto`}>
                {PLAY_LENGTHS.map((h) => (
                  <option key={h} value={h}>
                    {`${Math.floor(h)}${h % 1 ? "½" : ""} hours`}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <p className={`text-xs ${order.length >= MIN_BLOCKS ? "text-good" : "text-muted"}`}>
            {hm(shape.play)} of play after recap{shape.pause ? " and a break" : ""} · {shape.jobs.length} blocks fit · {order.length} {order.length === 1 ? "block" : "blocks"}, about {hm(planned)}
          </p>
        </div>
        <ol className="flex flex-col divide-y divide-border">
          {Array.from({ length: slots }, (_, i) => {
            const id = order[i];
            const label = i === 0 ? "Strong start" : `Block ${i + 1} · ${jobOf(i)}`;
            if (id)
              return (
                <li key={id}>
                  <BlockRow b={byId.get(id)!} label={label}>
                    <span className="hidden text-xs text-muted sm:inline">~{minutesFor(byId.get(id)!.type)} m</span>
                    <span className="flex shrink-0 gap-0.5 text-muted">
                      <button type="button" aria-label={`Move ${byId.get(id)!.name} up`} disabled={i === 0} onClick={() => set(move(order, i, i - 1))} className="grid size-9 place-items-center rounded-md hover:bg-surface-2 disabled:opacity-30">
                        ↑
                      </button>
                      <button type="button" aria-label={`Move ${byId.get(id)!.name} down`} disabled={i === order.length - 1} onClick={() => set(move(order, i, i + 1))} className="grid size-9 place-items-center rounded-md hover:bg-surface-2 disabled:opacity-30">
                        ↓
                      </button>
                      <button type="button" aria-label={`Take ${byId.get(id)!.name} off tonight`} onClick={() => set(order.filter((x) => x !== id))} className="grid size-9 place-items-center rounded-md hover:bg-surface-2">
                        ✕
                      </button>
                    </span>
                  </BlockRow>
                </li>
              );
            return (
              <li key={`slot-${i}`} aria-label={`Open slot: ${i === 0 ? "Strong start" : jobOf(i)}`}>
                <p className="px-3 pt-2 text-[11px] font-semibold uppercase tracking-wide text-muted">
                  {i === 0 ? `Strong start · ${jobOf(0)}` : label}
                  {i === nextOpen && blockJob(shape.jobs[i]) && <span className="ml-1 font-normal normal-case tracking-normal">: {blockJob(shape.jobs[i])!.blurb}</span>}
                </p>
                {i === nextOpen && ideas.length > 0 ? (
                  <div className="flex flex-col pb-1" role="group" aria-label="Recommended for this slot">
                    {ideas.map(({ block, why }) => (
                      <IdeaRow key={block.id} b={block} why={why} minutes={minutesFor(block.type)} onAdd={() => set([...order, block.id])} />
                    ))}
                  </div>
                ) : (
                  <p className="px-3 pb-2 text-sm text-muted">{i === nextOpen ? "Add a block from your shelf below, or make a new one." : "Open"}</p>
                )}
              </li>
            );
          })}
        </ol>
      </section>
      <AddFromShelf blocks={blocks} taken={new Set(order)} onAdd={(id) => set([...order, id])} label="Your shelf" newHref={newHref} shelfHref={shelfHref} />
    </div>
  );
}

/** Pass 3, spare blocks for the freeze kit: 1 or 2 blocks not on tonight's list. */
export function SparePicker({ blocks, value, onChange, newHref, shelfHref }: { blocks: PrepBlock[]; value?: PrepBlocks; onChange: (b: PrepBlocks) => void; newHref: string; shelfHref: string }) {
  const v = value ?? EMPTY;
  const byId = new Map(blocks.map((b) => [b.id, b]));
  const spares = v.spares.filter((id) => byId.has(id));
  return (
    <div className="flex flex-col gap-3">
      <section aria-label="Spare blocks" className={`${panel} overflow-hidden`}>
        <div className="border-b border-border bg-surface-2 px-3 py-2">
          <h4 className="text-sm font-semibold">Spare blocks</h4>
        </div>
        {spares.length === 0 ? (
          <p className="px-3 py-3 text-sm text-muted">None yet. A spare Fight, Chase or Talk block fits almost anywhere.</p>
        ) : (
          <ul className="flex flex-col divide-y divide-border">
            {spares.map((id) => (
              <li key={id}>
                <BlockRow b={byId.get(id)!} label="Spare">
                  <button type="button" aria-label={`Remove spare ${byId.get(id)!.name}`} onClick={() => onChange({ ...v, spares: spares.filter((x) => x !== id) })} className="grid size-9 shrink-0 place-items-center rounded-md text-muted hover:bg-surface-2">
                    ✕
                  </button>
                </BlockRow>
              </li>
            ))}
          </ul>
        )}
      </section>
      {spares.length < 2 && (
        <AddFromShelf
          blocks={blocks}
          taken={new Set([...v.order, ...spares])}
          onAdd={(id) => onChange({ ...v, spares: [...spares, id] })}
          label="Add a spare"
          newHref={newHref}
          shelfHref={shelfHref}
        />
      )}
    </div>
  );
}

export type SaveBlockField = (req: { blockId: string; key: string; value: string }) => Promise<unknown>;

/**
 * Pass 2, "Deepen each block": one card per block tonight with its six Deepen fields.
 * Writing saves onto the block itself; "Skip" marks an item done without writing.
 */
export function DeepenBlocks({
  blocks,
  value,
  onChange,
  fields,
  onField,
  worldId,
  index,
}: {
  blocks: PrepBlock[];
  value?: PrepBlocks;
  onChange: (b: PrepBlocks) => void;
  fields: BlockFieldMap;
  onField: (blockId: string, key: string, text: string) => void;
  worldId: string;
  index: SearchEntry[];
}) {
  const v = value ?? EMPTY;
  const byId = new Map(blocks.map((b) => [b.id, b]));
  const order = v.order.filter((id) => byId.has(id));
  const firstOpen = order.find((id) => deepenDone({ blocks: v }, id, fields).done.length < DEEPEN_FIELDS.length);
  if (order.length === 0) return <p className="rounded-lg bg-surface-2 px-3 py-3 text-sm text-muted">Pick tonight&rsquo;s blocks first. Each one shows up here to deepen.</p>;
  const mark = (id: string, key: string, on: boolean) => {
    const now = new Set(v.deepen?.[id] ?? []);
    if (on) now.add(key);
    else now.delete(key);
    onChange({ ...v, deepen: { ...(v.deepen ?? {}), [id]: [...now] } });
  };
  return (
    <ol aria-label="Blocks to deepen" className="flex flex-col gap-3">
      {order.map((id, i) => {
        const b = byId.get(id)!;
        const d = deepenDone({ blocks: v }, id, fields);
        const all = d.done.length === d.total;
        return (
          <li key={id}>
            <Card label={b.name} className="overflow-hidden">
              <details open={id === firstOpen} className="group">
                <summary className="cursor-pointer list-none hover:bg-surface-2 [&::-webkit-details-marker]:hidden [&>div]:border-transparent group-open:[&>div]:border-border">
                  <CardHeader
                    title={b.name}
                    type={<Badge tone={i === 0 ? "accent" : "muted"}>{i === 0 ? "Strong start" : `Block ${i + 1}`}</Badge>}
                    sub={[blockMeta(b).kind, blockMeta(b).job].filter(Boolean).join(" · ") || "Block"}
                    right={
                      <>
                        <span className={`text-xs font-medium tabular-nums ${all ? "text-good" : "text-muted"}`} aria-label={`${d.done.length} of ${d.total} done`}>
                          {all ? "✓ Deep" : `${d.done.length}/${d.total}`}
                        </span>
                        <span aria-hidden className="text-muted transition group-open:rotate-90">›</span>
                      </>
                    }
                  />
                </summary>
                <CardBody>
                  {b.summary && <p className="story text-muted">{b.summary}</p>}
                  {DEEPEN_FIELDS.map((f) => {
                    const text = fields[id]?.[f.key] ?? "";
                    const skipped = !text.trim() && (v.deepen?.[id] ?? []).includes(f.key);
                    return (
                      <DeepenField
                        key={f.key}
                        label={f.label}
                        hint={f.hint}
                        text={text}
                        skipped={skipped}
                        worldId={worldId}
                        index={index}
                        blockName={b.name}
                        onSave={(t) => onField(id, f.key, t)}
                        onSkip={(on) => mark(id, f.key, on)}
                      />
                    );
                  })}
                </CardBody>
                <CardFooter meta="Saves to the block">
                  {!all && (
                    <button type="button" onClick={() => onChange({ ...v, deepen: { ...(v.deepen ?? {}), [id]: DEEPEN_FIELDS.map((f) => f.key) } })} className={buttonQuiet}>
                      Good enough
                    </button>
                  )}
                  {b.href && (
                    <Link href={b.href} className="text-sm font-medium text-accent underline-offset-2 hover:underline">
                      Open the whole block
                    </Link>
                  )}
                </CardFooter>
              </details>
            </Card>
          </li>
        );
      })}
    </ol>
  );
}

function DeepenField({
  label,
  hint,
  text,
  skipped,
  worldId,
  index,
  blockName,
  onSave,
  onSkip,
}: {
  label: string;
  hint: string;
  text: string;
  skipped: boolean;
  worldId: string;
  index: SearchEntry[];
  blockName: string;
  onSave: (t: string) => void;
  onSkip: (on: boolean) => void;
}) {
  const [draft, setDraft] = useState(text);
  const written = !!text.trim();
  return (
    <div
      className="flex flex-col gap-1"
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null) && draft !== text) onSave(draft);
      }}
    >
      <div className="flex items-baseline justify-between gap-2">
        <p className="flex items-center gap-1.5 text-sm font-medium">
          <span aria-hidden className={`grid size-4 place-items-center rounded-full border text-[10px] ${written || skipped ? "border-accent bg-accent text-accent-text" : "border-muted"}`}>
            {written || skipped ? "✓" : ""}
          </span>
          {label}
        </p>
        {!written && (
          <button type="button" onClick={() => onSkip(!skipped)} aria-label={`${skipped ? "Undo skip" : "Skip"}: ${label}, ${blockName}`} className="text-xs text-muted hover:text-text hover:underline">
            {skipped ? "Undo skip" : "Skip"}
          </button>
        )}
      </div>
      {skipped ? (
        <p className="text-xs text-muted">Skipped for tonight.</p>
      ) : (
        <MentionTextarea value={draft} onChange={setDraft} index={index} worldId={worldId} label={`${label}, ${blockName}`} rows={draft.length > 80 ? 4 : 2} placeholder={hint} className="text-sm" />
      )}
    </div>
  );
}
