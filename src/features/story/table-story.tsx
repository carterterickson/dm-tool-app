import Link from "next/link";
import type { StoryRow } from "@/features/sessions/prep";
import { HintLadder } from "./hint-ladder";
import { clockView, hintLadder } from "./living";
import { RumorRoller } from "./rumor-roller";
import { ClockCard, type Ctx } from "./ui";

const head = "cursor-pointer eyebrow";

/**
 * Story tools for the table cockpit's agenda (T-07.02.03, T-03.10.02, T-07.05.02, T-03.09.03):
 * clocks to tick, situation cards, puzzle hint ladders and the rumor roll. Ticks and rumors
 * log to the live session.
 */
export function TableStory({ ctx, rows, preview }: { ctx: Ctx; rows: StoryRow[]; preview?: boolean }) {
  const of = (t: string) => rows.filter((r) => r.type === t);
  const byId = new Map(rows.map((r) => [r.id, r]));
  const clocks = of("clock").filter((c) => c.status !== "paused").sort((a, b) => Number(clockView(b).full) - Number(clockView(a).full) || a.name.localeCompare(b.name));
  const situations = of("situation").filter((s) => s.status !== "resolved");
  const puzzles = of("puzzle").filter((p) => p.status === "ready");
  const places = of("location").map((p) => ({ id: p.id, name: p.name }));
  const world = `/w/${ctx.worldId}/c/${ctx.campaignId}/world`;
  return (
    <section aria-label="Story tools" className="flex flex-col gap-3">
      {clocks.length > 0 && (
        <details open className="flex flex-col gap-2">
          <summary className={head}>Clocks ({clocks.length})</summary>
          <div className="mt-2 flex flex-col gap-2">
            {clocks.map((c) => (
              <ClockCard key={c.id} ctx={ctx} clock={c} owner={byId.get(c.fields.owner ?? "")} />
            ))}
          </div>
        </details>
      )}
      {situations.length > 0 && (
        <details className="flex flex-col gap-2">
          <summary className={head}>Situations ({situations.length})</summary>
          <ul className="mt-2 flex flex-col gap-2">
            {situations.map((s) => {
              const next = (s.fields.moves ?? "").split("\n").find(Boolean);
              return (
                <li key={s.id} className="flex flex-col gap-1 rounded-md border border-border bg-surface p-2 text-sm">
                  <Link href={`/w/${ctx.worldId}/lore/${s.id}`} className="font-medium hover:underline">{s.name}</Link>
                  {next && <span><span className="text-muted">Next move:</span> {next}</span>}
                  {s.fields.nothing && <span className="text-xs text-dm-only">If nobody acts: {s.fields.nothing}</span>}
                </li>
              );
            })}
          </ul>
        </details>
      )}
      {puzzles.length > 0 && (
        <details className="flex flex-col gap-2">
          <summary className={head}>Puzzles ({puzzles.length})</summary>
          <ul className="mt-2 flex flex-col gap-2">
            {puzzles.map((p) => (
              <li key={p.id} className="flex flex-col gap-1 rounded-md border border-border bg-surface p-2">
                <span className="text-sm font-medium">{p.name}</span>
                <HintLadder name={p.name} hints={hintLadder(p)} solution={p.fields.solution} failForward={p.fields.fail_forward} />
              </li>
            ))}
          </ul>
        </details>
      )}
      <details className="flex flex-col gap-2">
        <summary className={head}>Rumors</summary>
        <div className="mt-2">
          <RumorRoller worldId={ctx.worldId} campaignId={ctx.campaignId} rows={rows} places={places} preview={preview} />
        </div>
      </details>
      <Link href={world} className="text-xs text-muted underline">Open the living world</Link>
    </section>
  );
}
