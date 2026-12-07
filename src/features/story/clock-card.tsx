"use client";

import Link from "next/link";
import { useOptimistic, useState, useTransition, type ReactNode } from "react";
import { buttonQuiet } from "@/components/ui/styles";
import type { StoryRow } from "@/features/sessions/prep";
import { tick } from "./actions";
import { clockSlices, clockView } from "./living";

type Ctx = { worldId: string; campaignId: string };

/** Progress clock as an SVG pie (T-07.02.02). Reusable anywhere. */
/** Clock heat (design audit pick 4): gold while far off, ember past a third, oxblood past two thirds. */
export const heatVar = (filled: number, segments: number) => `var(--heat-${!segments || filled / segments < 0.34 ? 1 : filled / segments < 0.67 ? 2 : 3})`;

export function ClockPie({ segments, filled, size = 40, label }: { segments: number; filled: number; size?: number; label: string }) {
  const r = 20;
  return (
    <svg viewBox={`-1 -1 ${2 * r + 2} ${2 * r + 2}`} width={size} height={size} role="img" aria-label={`${label}: ${filled} of ${segments}`} className="shrink-0">
      {clockSlices(segments, r).map((d, i) => (
        <path key={i} d={d} className={i < filled ? "stroke-surface" : "fill-surface-2 stroke-border"} style={i < filled ? { fill: heatVar(filled, segments) } : undefined} strokeWidth={1} />
      ))}
    </svg>
  );
}

/**
 * Clock with tick and untick buttons. Ticks are logged to the live session when there is one.
 * The pie moves the moment you press, and the save runs behind it (Carter's review #221: a
 * 3 to 4 second wait before the clock moved).
 */
export function ClockCard({ ctx, clock, owner, header }: { ctx: Ctx; clock: StoryRow; owner?: StoryRow; header?: boolean }) {
  const base = clockView(clock);
  const [filled, setFilled] = useOptimistic(base.filled, (cur: number, by: number) => Math.min(base.segments, Math.max(0, cur + by)));
  const [, start] = useTransition();
  const [failed, setFailed] = useState(false);
  const full = filled >= base.segments;
  const press = (by: number) =>
    start(async () => {
      setFailed(false);
      setFilled(by);
      const fd = new FormData();
      fd.set("id", clock.id);
      fd.set("by", String(by));
      try {
        await tick(fd);
      } catch {
        setFailed(true);
      }
    });
  const buttons = (
    <div className="flex shrink-0 gap-1">
      <TickButton label={`Untick ${clock.name}`} disabled={filled <= 0} onPress={() => press(-1)}>
        −
      </TickButton>
      <TickButton label={`Tick ${clock.name}`} disabled={full} onPress={() => press(1)}>
        +
      </TickButton>
    </div>
  );
  const notes = (
    <>
      {full && clock.fields.trigger && <span className="text-xs text-dm-only">{clock.fields.trigger}</span>}
      {failed && (
        <span role="alert" className="text-xs text-bad">
          Couldn&apos;t save that tick. Try again.
        </span>
      )}
    </>
  );
  // A clock on its own (Clocks list) gets the card header (pick A, #294); inside another card it stays a compact row.
  if (header)
    return (
      <article aria-label={clock.name} className={`flex flex-col rounded-lg border bg-surface ${full ? "border-warn" : "border-border"}`}>
        <div className={`flex items-center justify-between gap-3 border-b px-3.5 py-2.5 ${full ? "border-warn" : "border-border"}`}>
          <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
            <Link href={`/w/${ctx.worldId}/lore/${clock.id}`} className="text-base leading-tight font-semibold hover:underline">
              {clock.name}
            </Link>
            <span className="inline-flex items-center rounded border border-border px-1.5 py-0.5 text-xs font-medium text-muted">clock</span>
          </span>
          <span className={`shrink-0 font-mono text-sm ${full ? "font-semibold text-warn" : "text-muted"}`}>
            {filled}/{base.segments}
            {full ? " full" : clock.status === "paused" ? " paused" : ""}
          </span>
        </div>
        <div className="flex items-center gap-3 px-3.5 py-3">
          <ClockPie segments={base.segments} filled={filled} label={clock.name} size={48} />
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            {owner && (
              <span className="text-xs">
                <span className="text-muted">Owner</span> {owner.name}
              </span>
            )}
            {notes}
          </div>
          {buttons}
        </div>
      </article>
    );
  return (
    <div className={`flex items-center gap-3 rounded-lg border p-3 ${full ? "border-warn bg-surface" : "border-border bg-surface"}`}>
      <ClockPie segments={base.segments} filled={filled} label={clock.name} size={48} />
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <Link href={`/w/${ctx.worldId}/lore/${clock.id}`} className="truncate text-sm font-medium hover:underline">
          {clock.name}
        </Link>
        <span className="text-xs text-muted">
          {filled}/{base.segments}
          {owner && <> · {owner.name}</>}
          {full && <span className="font-medium text-warn"> · full</span>}
          {clock.status === "paused" && " · paused"}
        </span>
        {notes}
      </div>
      {buttons}
    </div>
  );
}

function TickButton({ label, disabled, onPress, children }: { label: string; disabled?: boolean; onPress: () => void; children: ReactNode }) {
  return (
    <button type="button" aria-label={label} disabled={disabled} onClick={onPress} className={`${buttonQuiet} min-h-11 w-11 px-0 text-lg`}>
      {children}
    </button>
  );
}
