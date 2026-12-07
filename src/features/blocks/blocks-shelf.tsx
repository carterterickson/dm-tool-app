"use client";

import Link from "next/link";
import { useMemo, useState, useSyncExternalStore } from "react";
import { FilterSelect } from "@/components/ui/filter-select";
import { button, input } from "@/components/ui/styles";
import { BLOCK_GROUPS, BLOCK_JOBS, BLOCK_TYPES, blockJob, blockType, blockVariant, filterBlocks, type BlockCard } from "./catalog";
import { STARTER_BLOCKS, STARTER_CREDIT, STARTER_CREDIT_URL } from "./starter";

/** Where the preview flow keeps blocks it "saved" (dev pages only). */
export const PREVIEW_KEY = "dmtool:preview-blocks";

const noSubscribe = () => () => {};
const readPreview = () => {
  try {
    return sessionStorage.getItem(PREVIEW_KEY) ?? "[]";
  } catch {
    return "[]";
  }
};

function usePreviewBlocks(on: boolean): BlockCard[] {
  const raw = useSyncExternalStore(noSubscribe, on ? readPreview : () => "[]", () => "[]");
  return useMemo(() => {
    try {
      return JSON.parse(raw) as BlockCard[];
    } catch {
      return [];
    }
  }, [raw]);
}

const starters: BlockCard[] = STARTER_BLOCKS.map((b) => ({ id: b.id, name: b.name, summary: b.summary, type: b.type, variant: b.variant, job: b.job, source: "starter" }));

export function TypeBadge({ type }: { type: string }) {
  const t = blockType(type);
  return (
    <span aria-hidden className="grid size-9 shrink-0 place-items-center rounded-lg bg-accent-soft text-[11px] font-semibold text-accent">
      {t?.badge ?? "Bk"}
    </span>
  );
}

/** "Talk · Interrogate" and the job, as the card's meta line. */
export function blockMeta(b: Pick<BlockCard, "type" | "variant" | "job">) {
  const t = blockType(b.type);
  const v = blockVariant(b.type, b.variant);
  return { kind: [t?.label, v?.label].filter(Boolean).join(" · "), job: blockJob(b.job)?.label };
}

/**
 * Workshop → Blocks: your world's blocks (and older scenes and encounters) and the starter
 * library, filtered by type and by job. A block shows under its type and under its job.
 */
export function BlocksShelf({
  blocks,
  newHref,
  initial = {},
  saved,
  preview = false,
}: {
  blocks: BlockCard[];
  /** The "New block" page; starters add ?starter=<id>. */
  newHref: string;
  initial?: { type?: string; job?: string; shelf?: string };
  /** Name of a block just saved, for the status line. */
  saved?: string;
  preview?: boolean;
}) {
  const local = usePreviewBlocks(preview);
  const mine = useMemo(() => [...local, ...blocks], [local, blocks]);
  const [shelf, setShelf] = useState<"mine" | "starter">(initial.shelf === "starter" ? "starter" : "mine");
  const [type, setType] = useState(initial.type ?? "");
  const [job, setJob] = useState(initial.job ?? "");
  const [q, setQ] = useState("");
  const list = shelf === "mine" ? mine : starters;
  const shown = filterBlocks(list, { type, job, q });
  const count = (f: { type?: string; job?: string }) => filterBlocks(list, f).length;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-semibold tracking-tight">Blocks</h1>
          <p className="text-sm text-muted">Reusable pieces of a session. Pick a few, put them in order, and you&apos;re ready to play.</p>
        </div>
        <Link href={newHref} className={button}>
          New block
        </Link>
      </div>

      {saved && (
        <p role="status" className="rounded-md bg-accent-soft px-3 py-2 text-sm">
          Saved <strong>{saved}</strong>.
        </p>
      )}

      <div role="tablist" aria-label="Shelf" className="flex gap-1 self-start rounded-lg border border-border bg-surface p-1">
        {(
          [
            ["mine", `Your blocks (${mine.length})`],
            ["starter", `Starter library (${starters.length})`],
          ] as const
        ).map(([k, label]) => (
          <button
            key={k}
            type="button"
            role="tab"
            aria-selected={shelf === k}
            onClick={() => setShelf(k)}
            className={`min-h-11 rounded-md px-3 text-sm font-semibold sm:min-h-9 ${shelf === k ? "bg-accent-soft text-accent" : "text-muted hover:text-text"}`}
          >
            {label}
          </button>
        ))}
      </div>

      <div role="search" aria-label="Filter blocks" className="grid grid-cols-2 gap-3 sm:flex sm:flex-wrap sm:items-end">
        <FilterSelect
          label="Type"
          className="sm:w-56"
          value={type}
          onChange={setType}
          groups={[
            { options: [{ value: "", label: "All types", count: count({ job }) }] },
            ...BLOCK_GROUPS.map((g) => ({
              label: g,
              options: BLOCK_TYPES.filter((t) => t.group === g).map((t) => ({ value: t.key, label: t.label, count: count({ type: t.key, job }) })),
            })),
          ]}
        />
        <FilterSelect
          label="Job"
          className="sm:w-48"
          value={job}
          onChange={setJob}
          groups={[{ options: [{ value: "", label: "Any job", count: count({ type }) }, ...BLOCK_JOBS.map((j) => ({ value: j.key, label: j.label, count: count({ type, job: j.key }) }))] }]}
        />
        <label className="col-span-2 flex flex-col gap-1 text-sm font-medium sm:w-64">
          Search
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Name or words" className={input} />
        </label>
      </div>

      {shown.length === 0 ? (
        <div className="rounded-lg border border-dashed border-border p-6 text-center text-sm text-muted">
          {shelf === "mine" && mine.length === 0 ? (
            <>
              No blocks yet. Make one, or copy one from the{" "}
              <button type="button" onClick={() => setShelf("starter")} className="font-semibold text-accent underline underline-offset-2">
                starter library
              </button>
              .
            </>
          ) : (
            "Nothing matches these filters."
          )}
        </div>
      ) : (
        <ul aria-label={shelf === "mine" ? "Your blocks" : "Starter blocks"} className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {shown.map((b) => (
            <BlockItem key={b.id} b={b} newHref={newHref} />
          ))}
        </ul>
      )}

      {shelf === "starter" && (
        <p className="text-xs text-muted">
          {STARTER_CREDIT}{" "}
          <a href={STARTER_CREDIT_URL} className="underline underline-offset-2" target="_blank" rel="noreferrer">
            Lazy GM&apos;s Resource Document
          </a>
        </p>
      )}
    </div>
  );
}

function BlockItem({ b, newHref }: { b: BlockCard; newHref: string }) {
  const meta = blockMeta(b);
  const href = b.source === "starter" ? `${newHref}${newHref.includes("?") ? "&" : "?"}starter=${b.id}` : b.href;
  return (
    <li className="flex gap-3 rounded-lg border border-border bg-surface p-3 shadow-[var(--shadow-card)]">
      <TypeBadge type={b.type} />
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        {href && b.source !== "starter" ? (
          <Link href={href} className="font-semibold underline-offset-2 hover:underline">
            {b.name}
          </Link>
        ) : (
          <span className="font-semibold">{b.name}</span>
        )}
        {b.summary && <p className="line-clamp-2 text-sm text-muted">{b.summary}</p>}
        <p className="flex flex-wrap items-center gap-1.5 text-xs text-muted">
          {meta.kind && <span>{meta.kind}</span>}
          {meta.job && <span className="rounded-full bg-surface-2 px-2 py-0.5 font-semibold text-text">{meta.job}</span>}
          {b.source === "session" && <span>From your sessions</span>}
          {b.source === "starter" && (
            <Link href={href!} className="ml-auto font-semibold text-accent underline-offset-2 hover:underline" aria-label={`Use ${b.name}`}>
              Use this
            </Link>
          )}
        </p>
      </div>
    </li>
  );
}
