import Link from "next/link";
import type { StoryRow } from "@/features/sessions/prep";
import { moveBeat, setPartyBeat } from "./actions";
import { DragReorder } from "./drag-reorder";
import { storylineLanes, type ArcLane, type BeatView } from "./living";
import { AddForm, Badge, Bar, Empty, lore, Section, Status, type Ctx } from "./ui";

const beatTone: Record<string, "accent" | "good" | "muted" | "warn"> = { "in play": "accent", done: "good", skipped: "muted", changed: "warn" };

/** Storyline map (F-03.01): arcs as lanes, beats as cards, the party marker on the current beat. */
export function ArcsBoard({ ctx, rows, preview }: { ctx: Ctx; rows: StoryRow[]; preview?: boolean }) {
  const lanes = storylineLanes(rows);
  const names = new Map(rows.map((r) => [r.id, r.name]));
  return (
    <Section id="arcs" title="Storyline map" hint="Arcs run left to right as lanes. Mark where the party is; the old beat is marked done.">
      <AddForm ctx={ctx} type="arc" placeholder="New arc, e.g. The Drowned King rises" fields={{ order: String(lanes.length + 1) }} />
      {lanes.length === 0 && <Empty>No arcs yet. Add one, then add beats: things that could happen, not a script.</Empty>}
      <div className="flex flex-col gap-4">
        {lanes.map((lane) => (
          <Lane key={lane.id || "loose"} ctx={ctx} lane={lane} names={names} preview={preview} />
        ))}
      </div>
    </Section>
  );
}

function Lane({ ctx, lane, names, preview }: { ctx: Ctx; lane: ArcLane; names: Map<string, string>; preview?: boolean }) {
  return (
    <div className="flex flex-col gap-3 rounded-lg border border-border bg-surface-2 p-3">
      {/* Card header (pick A, #294): title + labels together, status on the right, a line under it. */}
      <div className="-mx-3 flex flex-wrap items-center justify-between gap-x-3 gap-y-2 border-b border-border px-3 pb-2.5">
        <div className="flex min-w-0 flex-col gap-0.5">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            {lane.id ? (
              <Link href={lore(ctx, lane.id)} className="text-base font-semibold hover:underline">
                {lane.name}
              </Link>
            ) : (
              <span className="text-base font-semibold text-muted">{lane.name}</span>
            )}
            {lane.id && <Badge>arc</Badge>}
            {lane.id && lane.fields.villain && names.get(lane.fields.villain) && <Badge tone="dm">vs {names.get(lane.fields.villain)}</Badge>}
          </div>
          {lane.fields.question && <span className="text-sm text-muted">{lane.fields.question}</span>}
        </div>
        {lane.id && (
          <div className="flex items-center gap-2 text-xs text-muted">
            <span>
              {lane.progress.done}/{lane.progress.total} beats
            </span>
            <Status row={lane} />
          </div>
        )}
      </div>
      {lane.id && <Bar value={lane.progress.done} max={lane.progress.total} label={`${lane.name} progress`} />}
      <DragReorder ids={lane.beats.map((b) => b.id)} label={`Beats in ${lane.name}`} className="relative flex gap-2 overflow-x-auto pb-1" preview={preview}>
        {lane.beats.map((b, i) => (
          <Beat key={b.id} ctx={ctx} lane={lane} beat={b} prev={lane.beats[i - 1]} next={lane.beats[i + 1]} names={names} />
        ))}
        {lane.id && (
          <li className="flex w-56 shrink-0 flex-col justify-center rounded-md border border-dashed border-border p-2">
            <AddForm ctx={ctx} type="beat" placeholder="Next beat" small fields={{ arc: lane.id, order: String((lane.beats.at(-1)?.order ?? 0) + 1) }} />
          </li>
        )}
      </DragReorder>
    </div>
  );
}

function Beat({ ctx, lane, beat, prev, next, names }: { ctx: Ctx; lane: ArcLane; beat: BeatView; prev?: BeatView; next?: BeatView; names: Map<string, string> }) {
  return (
    <li
      draggable
      data-drag-id={beat.id}
      title="Drag to reorder"
      className={`flex w-56 shrink-0 cursor-grab flex-col gap-2 rounded-md border bg-surface p-2 ${beat.here ? "border-accent ring-2 ring-accent" : "border-border"} ${beat.status === "skipped" ? "opacity-60" : ""}`}
    >
      {beat.here && <span className="text-xs font-semibold text-accent">▼ Party is here</span>}
      {beat.branchOf && names.get(beat.branchOf) && <span className="text-xs text-muted">↳ branches from {names.get(beat.branchOf)}</span>}
      <Link href={lore(ctx, beat.id)} className="text-sm font-medium hover:underline">
        {beat.name}
      </Link>
      {beat.fields.trigger && <span className="text-xs text-muted">When: {beat.fields.trigger}</span>}
      <div className="mt-auto flex flex-wrap items-center gap-1">
        <Badge tone={beatTone[beat.status] ?? "muted"}>{beat.status || "planned"}</Badge>
        <Status row={beat} />
      </div>
      {beat.status === "skipped" && <span className="text-xs text-muted">Skipped: reuse it in another arc by editing its arc.</span>}
      {lane.id && (
        <div className="flex gap-1">
          {!beat.here && (
            <form action={setPartyBeat} className="flex-1">
              <input type="hidden" name="arcId" value={lane.id} />
              <input type="hidden" name="beatId" value={beat.id} />
              <button className="min-h-9 w-full rounded border border-border text-xs hover:bg-surface-2">Party here</button>
            </form>
          )}
          <Swap beat={beat} other={prev} label="Move earlier" glyph="←" />
          <Swap beat={beat} other={next} label="Move later" glyph="→" />
        </div>
      )}
    </li>
  );
}

function Swap({ beat, other, label, glyph }: { beat: BeatView; other?: BeatView; label: string; glyph: string }) {
  if (!other) return null;
  const a = beat.order === other.order ? other.order + (glyph === "←" ? -1 : 1) : other.order;
  return (
    <form action={moveBeat}>
      <input type="hidden" name="id" value={beat.id} />
      <input type="hidden" name="order" value={Math.max(0, a)} />
      <input type="hidden" name="swapId" value={other.id} />
      <input type="hidden" name="swapOrder" value={beat.order} />
      <button aria-label={`${label}: ${beat.name}`} className="min-h-9 w-9 rounded border border-border text-xs hover:bg-surface-2">
        {glyph}
      </button>
    </form>
  );
}
