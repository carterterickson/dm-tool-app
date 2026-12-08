"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { BLOCK_TYPES, blockJob, type PrepBlock } from "@/features/blocks/catalog";
import { blockMeta, TypeBadge } from "@/features/blocks/blocks-shelf";
import { buttonQuiet, input, select } from "@/components/ui/styles";
import { MIN_BLOCKS, type PrepBlocks } from "./prep";
import { DEFAULT_HOURS, hm, minutesFor, PLAY_LENGTHS, recommendBlocks, sessionShape, type PlanContext } from "./plan";
import { AddBlock, type BlockIdeaApi } from "./prep-add-block";
import { IdeaRow, type AiCtx } from "./prep-plan";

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
function AddFromShelf({ blocks, taken, onAdd, label, newHref, shelfHref, bare = false }: { blocks: PrepBlock[]; taken: Set<string>; onAdd: (id: string) => void; label: string; newHref?: string; shelfHref: string; bare?: boolean }) {
  const [q, setQ] = useState("");
  const [type, setType] = useState("");
  const left = useMemo(() => {
    const words = q.trim().toLowerCase();
    return blocks.filter((b) => !taken.has(b.id) && (!type || b.type === type) && (!words || `${b.name} ${b.summary}`.toLowerCase().includes(words)));
  }, [blocks, taken, q, type]);
  const types = BLOCK_TYPES.filter((t) => blocks.some((b) => b.type === t.key));
  return (
    <section aria-label={label} className={bare ? "flex flex-col gap-2" : `${panel} flex flex-col gap-2 p-3`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className={bare ? "sr-only" : "text-sm font-semibold"}>{label}</h4>
        <span className="flex gap-3 text-sm">
          {newHref && (
            <Link href={newHref} className="font-medium text-accent underline-offset-2 hover:underline">
              New block
            </Link>
          )}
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
export function TonightPicker({
  blocks: saved,
  value,
  onChange,
  shelfHref,
  ctx,
  worldId,
  ai = null,
  ideaApi,
  preview = false,
  onMade,
}: {
  /** A block made here (AI or Build it): the page adds it to tonight and to its field map. */
  onMade?: (b: PrepBlock) => void;
  blocks: PrepBlock[];
  value?: PrepBlocks;
  onChange: (b: PrepBlocks) => void;
  newHref?: string;
  shelfHref: string;
  ctx?: PlanContext;
  worldId: string;
  ai?: AiCtx;
  ideaApi?: BlockIdeaApi;
  preview?: boolean;
}) {
  // Blocks made here show at once, before the page's server data catches up.
  const [made, setMade] = useState<PrepBlock[]>([]);
  const blocks = useMemo(() => [...saved, ...made.filter((m) => !saved.some((b) => b.id === m.id))], [saved, made]);
  const v = value ?? EMPTY;
  const byId = new Map(blocks.map((b) => [b.id, b]));
  const order = v.order.filter((id) => byId.has(id));
  const set = (next: string[]) => onChange({ ...v, order: next, spares: v.spares.filter((s) => !next.includes(s)) });
  const latest = useRef({ v, order, onChange });
  useEffect(() => {
    latest.current = { v, order, onChange };
  });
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
                  <p className="px-3 pb-2 text-sm text-muted">{i === nextOpen ? "Add a block below: the AI can make one, or build it yourself." : "Open"}</p>
                )}
              </li>
            );
          })}
        </ol>
      </section>
      <AddBlock
        worldId={worldId}
        shelfHref={shelfHref}
        job={nextOpen >= 0 ? shape.jobs[nextOpen] : "obstacle"}
        slotLabel={nextOpen === 0 ? "the strong start" : nextOpen > 0 ? `block ${nextOpen + 1}, ${jobOf(nextOpen)?.toLowerCase()}` : `block ${order.length + 1}, an extra`}
        ai={ai}
        api={ideaApi}
        preview={preview}
        context={{
          tonight: order.map((id) => { const b = byId.get(id)!; return `${b.name} (${[b.type, b.variant, b.job].filter(Boolean).join(", ")})`.slice(0, 240); }).slice(0, 12),
          threads: (ctx?.threads ?? []).map((t) => t.slice(0, 200)).slice(0, 12),
          spotlight: (ctx?.spotlight ?? []).map((id) => ctx?.pcs.find((p) => p.id === id)?.name ?? "").filter(Boolean).map((n) => n.slice(0, 400)).slice(0, 6),
          situations: (ctx?.situations ?? []).map((t) => t.slice(0, 200)).slice(0, 12),
        }}
        shelf={<AddFromShelf blocks={blocks} taken={new Set(order)} onAdd={(id) => set([...order, id])} label="Your shelf" shelfHref={shelfHref} bare />}
        onAdded={(b) => {
          setMade((m) => [...m, b]);
          // The page adds it to tonight from its latest state (this step may be gone by the time a save ends).
          if (onMade) return onMade(b);
          const now = latest.current;
          now.onChange({ ...now.v, order: [...now.order, b.id], spares: now.v.spares.filter((s) => s !== b.id) });
        }}
      />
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
