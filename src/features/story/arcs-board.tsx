import Link from "next/link";
import type { StoryRow } from "@/features/sessions/prep";
import { editHref } from "@/lib/back-path";
import { moveBeat, setPartyBeat } from "./actions";
import { BeatAi } from "./ai-spots";
import { DragReorder } from "./drag-reorder";
import { storylineLanes, type ArcLane, type BeatView } from "./living";
import { AddForm, Bar, Empty, lore, Status, type Ctx } from "./ui";

/**
 * Story arcs, pick B (card #568): one card per arc with its question, stakes and progress, and
 * the beats as a numbered list. "Move here" moves the party marker; the old beat is marked done.
 * Two arcs sit side by side on a laptop; one column on a phone.
 */
export function ArcsBoard({ ctx, rows, preview, back }: { ctx: Ctx; rows: StoryRow[]; preview?: boolean; back?: string }) {
  const lanes = storylineLanes(rows);
  const names = new Map(rows.map((r) => [r.id, r.name]));
  return (
    <div className="flex flex-col gap-4">
      <div className="max-w-xl">
        <AddForm ctx={ctx} type="arc" placeholder="New arc, e.g. The Drowned King rises" fields={{ order: String(lanes.length + 1) }} />
      </div>
      {lanes.length === 0 && <Empty>No arcs yet. Add one, then add beats: things that could happen, not a script.</Empty>}
      <div className={`grid items-start gap-4 ${lanes.length > 1 ? "lg:grid-cols-2" : "max-w-3xl"}`}>
        {lanes.map((lane) => (
          <ArcCard key={lane.id || "loose"} ctx={ctx} lane={lane} names={names} preview={preview} back={back} />
        ))}
      </div>
    </div>
  );
}

function ArcCard({ ctx, lane, names, preview, back }: { ctx: Ctx; lane: ArcLane; names: Map<string, string>; preview?: boolean; back?: string }) {
  const villain = lane.fields.villain ? names.get(lane.fields.villain) : undefined;
  const nextOrder = (lane.beats.at(-1)?.order ?? 0) + 1;
  return (
    <article aria-label={lane.name} className="flex min-w-0 flex-col gap-3 rounded-lg border border-border bg-surface p-4">
      <div className="flex flex-wrap items-start gap-x-3 gap-y-2">
        <div className="flex min-w-0 basis-56 flex-1 flex-col gap-1">
          {lane.id ? (
            <Link href={lore(ctx, lane.id)} className="text-base font-semibold hover:underline">
              {lane.name}
            </Link>
          ) : (
            <span className="text-base font-semibold text-muted">{lane.name}</span>
          )}
          {lane.fields.question && <p className="text-[15px] leading-snug">{lane.fields.question}</p>}
        </div>
        {lane.id && (
          <div className="flex items-center gap-2">
            <Status row={lane} />
            <Link href={editHref(ctx.worldId, lane.id, back)} className="text-sm text-accent hover:underline">
              Edit
            </Link>
          </div>
        )}
      </div>
      {(villain || lane.fields.stakes) && (
        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1 text-sm">
          {villain && <span className="rounded border border-dm-only-line px-1.5 py-0.5 text-xs font-medium text-dm-only">vs {villain}</span>}
          {lane.fields.stakes && <span className="min-w-0 flex-1 text-muted">{lane.fields.stakes}</span>}
        </div>
      )}
      {lane.id && lane.progress.total > 0 && (
        <div className="flex items-center gap-2">
          <Bar value={lane.progress.done} max={lane.progress.total} label={`${lane.name} progress`} />
          <span className="shrink-0 text-xs text-muted">
            {lane.progress.done} of {lane.progress.total} done
          </span>
        </div>
      )}
      {lane.beats.length > 0 ? (
        <DragReorder ids={lane.beats.map((b) => b.id)} label={`Beats in ${lane.name}`} className="-mx-4 flex flex-col" preview={preview}>
          {lane.beats.map((b, i) => (
            <BeatRow key={b.id} ctx={ctx} lane={lane} beat={b} n={i + 1} prev={lane.beats[i - 1]} next={lane.beats[i + 1]} names={names} />
          ))}
        </DragReorder>
      ) : (
        lane.id && <p className="text-sm text-muted">No beats yet. Add what could happen first.</p>
      )}
      {lane.id && (
        <div className="flex flex-col gap-2 border-t border-border pt-3">
          <AddForm ctx={ctx} type="beat" placeholder="Next beat…" small fields={{ arc: lane.id, order: String(nextOrder) }} />
          <BeatAi
            worldId={ctx.worldId}
            campaignId={ctx.campaignId}
            arc={{ id: lane.id, name: lane.name, question: lane.fields.question ?? "", stakes: lane.fields.stakes ?? "" }}
            beats={lane.beats.map((b) => b.name)}
            order={nextOrder}
            preview={preview}
          />
        </div>
      )}
    </article>
  );
}

function BeatRow({ ctx, lane, beat, n, prev, next, names }: { ctx: Ctx; lane: ArcLane; beat: BeatView; n: number; prev?: BeatView; next?: BeatView; names: Map<string, string> }) {
  const done = beat.status === "done";
  const skipped = beat.status === "skipped";
  return (
    <li
      draggable
      data-drag-id={beat.id}
      title="Drag to reorder"
      className={`flex cursor-grab flex-wrap items-start gap-x-3 gap-y-1.5 border-t border-border px-4 py-2.5 ${beat.here ? "border-t-transparent bg-accent-soft" : ""} ${skipped ? "opacity-60" : ""}`}
    >
      <span
        aria-hidden
        className={`mt-0.5 grid size-6 shrink-0 place-items-center rounded-full text-xs font-semibold ${done ? "border border-good text-good" : beat.here ? "bg-accent text-accent-text" : "border border-border text-muted"}`}
      >
        {done ? "✓" : n}
      </span>
      <div className="flex min-w-0 flex-1 basis-40 flex-col gap-0.5">
        <Link href={lore(ctx, beat.id)} className={`text-sm font-semibold hover:underline ${done ? "text-muted" : ""}`}>
          {beat.name}
        </Link>
        {beat.fields.trigger && <span className="text-xs text-muted">When: {beat.fields.trigger}</span>}
        {beat.branchOf && names.get(beat.branchOf) && <span className="text-xs text-muted">↳ branches from {names.get(beat.branchOf)}</span>}
        {skipped && <span className="text-xs text-muted">Skipped: reuse it in another arc by editing its arc.</span>}
        {beat.status === "changed" && <span className="text-xs text-warn">Changed in play</span>}
      </div>
      <div className="flex shrink-0 basis-full flex-wrap items-center justify-end gap-1 pl-9 sm:basis-auto sm:pl-0">
        {beat.here ? (
          <span className="rounded-full bg-accent px-2 py-0.5 text-xs font-semibold text-accent-text">Party here</span>
        ) : (
          lane.id &&
          !done &&
          !skipped && (
            <form action={setPartyBeat}>
              <input type="hidden" name="arcId" value={lane.id} />
              <input type="hidden" name="beatId" value={beat.id} />
              <button aria-label={`Move the party here: ${beat.name}`} className="min-h-9 rounded px-2 text-xs font-medium text-accent hover:bg-surface-2">
                Move here
              </button>
            </form>
          )
        )}
        <Status row={beat} />
        <Swap beat={beat} other={prev} label="Move earlier" glyph="↑" />
        <Swap beat={beat} other={next} label="Move later" glyph="↓" />
      </div>
    </li>
  );
}

function Swap({ beat, other, label, glyph }: { beat: BeatView; other?: BeatView; label: string; glyph: string }) {
  if (!other) return <span aria-hidden className="w-8" />;
  const a = beat.order === other.order ? other.order + (glyph === "↑" ? -1 : 1) : other.order;
  return (
    <form action={moveBeat}>
      <input type="hidden" name="id" value={beat.id} />
      <input type="hidden" name="order" value={Math.max(0, a)} />
      <input type="hidden" name="swapId" value={other.id} />
      <input type="hidden" name="swapOrder" value={beat.order} />
      <button aria-label={`${label}: ${beat.name}`} className="min-h-9 w-8 rounded text-xs text-muted hover:bg-surface-2">
        {glyph}
      </button>
    </form>
  );
}
