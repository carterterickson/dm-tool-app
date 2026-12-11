import Link from "next/link";
import {
  Card,
  CardBody,
  CardHeader,
  CardPart,
} from "@/components/ui/card-parts";
import type { StoryRow } from "@/features/sessions/prep";
import { addStarterPuzzle, reinforceHint } from "./actions";
import { ClueMap } from "./clue-map";
import { HintLadder } from "./hint-ladder";
import { conclusionCheck, foreshadowLedger, hintLadder } from "./living";
import { STARTER_PUZZLES } from "./puzzles";
import { ClueAi, ConclusionAi, PuzzleAi } from "./ai-spots";
import { ClueTick } from "@/features/sessions/clue-tick";
import { AddForm, Badge, Empty, lore, Section, Status, type Ctx } from "./ui";
import { PencilIcon } from "@/features/ai/field-ai";
import { editHref } from "@/lib/back-path";

/** An always-there Edit link for a conclusion or clue (review #503). */
function EditLink({ ctx, id, name }: { ctx: Ctx; id: string; name: string }) {
  return (
    <Link
      href={editHref(
        ctx.worldId,
        id,
        `/w/${ctx.worldId}/c/${ctx.campaignId}/story/mysteries`,
      )}
      aria-label={`Edit ${name}`}
      title="Edit"
      className="inline-flex min-h-9 shrink-0 items-center gap-1 rounded-md px-1.5 text-xs font-medium text-muted hover:bg-surface-2 hover:text-accent"
    >
      <PencilIcon /> Edit
    </Link>
  );
}

/** A row of clue boxes: found ones filled, open ones outlined, missing ones (under three) dashed. */
function ClueMeter({
  found,
  open,
  min = 3,
}: {
  found: number;
  open: number;
  min?: number;
}) {
  const n = Math.max(found + open, min);
  return (
    <span className="flex gap-1" aria-hidden>
      {Array.from({ length: n }, (_, i) => (
        <span
          key={i}
          className={`h-2.5 w-5 rounded-sm ${i < found ? "bg-good" : i < found + open ? "border border-accent bg-accent-soft" : "border border-dashed border-warn"}`}
        />
      ))}
    </span>
  );
}

/**
 * Mysteries, pick A (card #568): conclusion cards with a clue meter, tick boxes and where each
 * clue is; foreshadowing and puzzles in smaller cards; the clue map behind a button.
 * Three-clue checker, foreshadowing ledger and puzzle library (F-03.05, F-03.07, F-03.10).
 */
export function MysteriesBoard({
  ctx,
  rows,
  current,
  preview = false,
}: {
  ctx: Ctx;
  rows: StoryRow[];
  current: number;
  /** Dev previews: canned AI options. */ preview?: boolean;
}) {
  const conclusions = conclusionCheck(rows);
  const clues = rows.filter((r) => r.type === "clue");
  const hints = foreshadowLedger(rows, current);
  const puzzles = rows.filter((r) => r.type === "puzzle");
  const names = new Map(rows.map((r) => [r.id, r.name]));
  const have = new Set(puzzles.map((p) => p.name));
  const low = conclusions.filter((c) => c.warn).length;
  const ready = conclusions.filter((c) => !c.warn).length;

  return (
    <div className="flex flex-col gap-6">
      <section aria-labelledby="conclusions-h" className="flex flex-col gap-3">
        <h2 id="conclusions-h" className="sr-only">
          Conclusions (three-clue check)
        </h2>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          {ready > 0 && <Badge tone="good">{ready} ready (3+ clues)</Badge>}
          {low > 0 && <Badge tone="warn">{low} below three clues</Badge>}
          <Badge>{hints.length} foreshadowing</Badge>
          <Badge>
            {puzzles.length} puzzle{puzzles.length === 1 ? "" : "s"}
          </Badge>
        </div>
        <div className="flex flex-col gap-2 rounded-lg border border-dashed border-border p-3">
          <AddForm
            ctx={ctx}
            type="conclusion"
            placeholder="The players must figure out… e.g. Ysolde set the fire"
          />
          <ConclusionAi
            worldId={ctx.worldId}
            campaignId={ctx.campaignId}
            conclusions={conclusions.map((c) => c.name)}
            threads={rows
              .filter(
                (r) =>
                  r.type === "thread" &&
                  r.status !== "resolved" &&
                  r.status !== "dropped",
              )
              .map((r) => r.name)}
            preview={preview}
          />
        </div>
        {conclusions.length === 0 && (
          <Empty>
            No conclusions yet. Add what the players must figure out, then three
            clues for it.
          </Empty>
        )}
        <ul className="flex flex-col gap-3">
          {conclusions.map((c) => {
            const mine = clues.filter((k) => k.fields.conclusion === c.id);
            return (
              <li key={c.id}>
                <article
                  aria-label={c.name}
                  className={`flex flex-col gap-3 rounded-lg border bg-surface p-4 ${c.warn ? "border-warn" : "border-border"}`}
                >
                  <div className="flex flex-wrap items-start gap-x-4 gap-y-2">
                    <div className="flex min-w-0 basis-64 flex-1 flex-col gap-0.5">
                      <span className="text-xs font-semibold uppercase tracking-wide text-muted">
                        The players must figure out
                      </span>
                      <Link
                        href={lore(ctx, c.id)}
                        className="text-lg font-semibold leading-snug hover:underline"
                      >
                        {c.name}
                      </Link>
                      {c.summary && (
                        <p className="text-sm text-muted">{c.summary}</p>
                      )}
                    </div>
                    <div className="flex flex-col items-start gap-1.5 sm:items-end">
                      <ClueMeter found={c.found} open={c.open} />
                      <span
                        className={`text-xs ${c.warn ? "font-medium text-warn" : "text-muted"}`}
                      >
                        {c.reachable} reachable · {c.found} found
                      </span>
                      <span className="flex items-center gap-1">
                        <EditLink ctx={ctx} id={c.id} name={c.name} />
                        <Status row={c} />
                      </span>
                    </div>
                  </div>
                  {c.warn && (
                    <p className="text-xs text-warn">
                      Add {3 - c.reachable} more clue
                      {3 - c.reachable === 1 ? "" : "s"}, or have a villain act
                      and drop one (proactive clue).
                    </p>
                  )}
                  {mine.length > 0 && (
                    <ul
                      aria-label={`Clues for ${c.name}`}
                      className="-mx-4 flex flex-col"
                    >
                      {mine.map((k) => (
                        <li
                          key={k.id}
                          className="flex items-start gap-3 border-t border-border px-4 py-2"
                        >
                          <span className="pt-0.5">
                            <ClueTick
                              id={k.id}
                              found={k.status === "found"}
                              name={k.name}
                            />
                          </span>
                          <div className="flex min-w-0 flex-1 flex-col">
                            <Link
                              href={lore(ctx, k.id)}
                              className={`text-sm ${k.status === "found" ? "text-muted line-through" : k.status === "lost" ? "text-muted" : "hover:underline"}`}
                            >
                              {k.name}
                              {k.status === "lost" && (
                                <span className="text-xs no-underline">
                                  {" "}
                                  (lost)
                                </span>
                              )}
                            </Link>
                            {k.fields.where ? (
                              <span className="text-xs text-muted">
                                ⌖ {k.fields.where}
                              </span>
                            ) : (
                              <span className="text-xs text-warn">
                                Where can they find it? Not set yet
                              </span>
                            )}
                          </div>
                          <EditLink ctx={ctx} id={k.id} name={k.name} />
                        </li>
                      ))}
                    </ul>
                  )}
                  <div className="flex flex-col gap-2 border-t border-border pt-3">
                    <AddForm
                      ctx={ctx}
                      type="clue"
                      placeholder="A clue that points here…"
                      small
                      fields={{ conclusion: c.id }}
                    />
                    <ClueAi
                      worldId={ctx.worldId}
                      campaignId={ctx.campaignId}
                      conclusion={{
                        id: c.id,
                        name: c.name,
                        summary: c.summary ?? "",
                      }}
                      clues={mine.map(
                        (k) =>
                          k.name +
                          (k.fields.where ? ` (${k.fields.where})` : ""),
                      )}
                      preview={preview}
                    />
                  </div>
                </article>
              </li>
            );
          })}
        </ul>
      </section>

      <details className="group rounded-lg border border-border bg-surface">
        <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 px-4 text-sm font-medium">
          <span>
            Clue map{" "}
            <span className="font-normal text-muted">
              · where each clue sits and what it leads to
            </span>
          </span>
          <span className="text-accent group-open:hidden">Show</span>
          <span className="hidden text-accent group-open:inline">Hide</span>
        </summary>
        <div className="border-t border-border p-3">
          <ClueMap rows={rows} />
        </div>
      </details>

      <div className="grid items-start gap-4 lg:grid-cols-2">
        <div className="rounded-lg border border-border bg-surface p-4">
          <Section
            id="foreshadow"
            title="Foreshadowing"
            hint={`Hints you planted and what they set up. Stale after 4 sessions without a mention. This is session ${current}.`}
          >
            <AddForm
              ctx={ctx}
              type="foreshadow"
              placeholder="A hint you planted, e.g. The bay smells of iron"
              fields={{ planted_in: String(current) }}
            />
            {hints.length === 0 && <Empty>Nothing planted yet.</Empty>}
            <ul className="flex flex-col gap-2">
              {hints.map((h) => (
                <li
                  key={h.id}
                  className={`flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-surface p-3 ${h.stale ? "border-warn" : "border-border"}`}
                >
                  <div className="flex min-w-0 flex-col">
                    <Link
                      href={lore(ctx, h.id)}
                      className="font-medium hover:underline"
                    >
                      {h.name}
                    </Link>
                    <span className="text-xs text-muted">
                      {h.fields.planted_in
                        ? `planted s${h.fields.planted_in}`
                        : "not dated"}
                      {h.fields.reinforced_in &&
                        ` · again s${h.fields.reinforced_in}`}
                      {h.fields.sets_up &&
                        names.get(h.fields.sets_up) &&
                        ` · sets up ${names.get(h.fields.sets_up)}`}
                      {h.stale && (
                        <span className="font-medium text-warn"> · stale</span>
                      )}
                    </span>
                  </div>
                  <span className="flex items-center gap-2">
                    {(h.status === "planted" || h.status === "reinforced") && (
                      <form action={reinforceHint}>
                        <input type="hidden" name="id" value={h.id} />
                        <input type="hidden" name="session" value={current} />
                        <button className="min-h-11 rounded border sm:min-h-9 border-border px-2 text-xs hover:bg-surface-2">
                          Mentioned again
                        </button>
                      </form>
                    )}
                    <Status row={h} />
                  </span>
                </li>
              ))}
            </ul>
          </Section>
        </div>

        <div className="rounded-lg border border-border bg-surface p-4">
          <Section
            id="puzzles"
            title="Puzzles"
            hint="Hints reveal one at a time. Edit a puzzle to attach a handout or change hints."
          >
            {puzzles.length === 0 && (
              <Empty>
                No puzzles yet. Add one from the starter library below.
              </Empty>
            )}
            <ul className="flex flex-col gap-3">
              {puzzles.map((p) => (
                <li key={p.id} className="flex">
                  <Card label={p.name} className="w-full">
                    <CardHeader
                      title={
                        <Link
                          href={lore(ctx, p.id)}
                          className="hover:underline"
                        >
                          {p.name}
                        </Link>
                      }
                      type={p.fields.kind && <Badge>{p.fields.kind}</Badge>}
                      right={<Status row={p} />}
                    />
                    <CardBody>
                      {p.fields.setup && (
                        <CardPart label="Setup">
                          <p>{p.fields.setup}</p>
                        </CardPart>
                      )}
                      <CardPart label="Hints">
                        <HintLadder
                          name={p.name}
                          hints={hintLadder(p)}
                          solution={p.fields.solution}
                          failForward={p.fields.fail_forward}
                        />
                        <PuzzleAi
                          worldId={ctx.worldId}
                          campaignId={ctx.campaignId}
                          puzzle={{
                            id: p.id,
                            name: p.name,
                            summary: p.summary ?? "",
                            fields: p.fields as Record<string, string>,
                          }}
                        />
                      </CardPart>
                    </CardBody>
                  </Card>
                </li>
              ))}
            </ul>
            <details className="rounded-lg border border-border bg-surface-2 p-3">
              <summary className="cursor-pointer text-sm font-medium">
                Starter library ({STARTER_PUZZLES.length} puzzles)
              </summary>
              <ul className="mt-3 flex flex-col gap-2">
                {STARTER_PUZZLES.map((p) => (
                  <li
                    key={p.key}
                    className="flex items-start justify-between gap-2 rounded-md border border-border bg-surface p-2"
                  >
                    <div className="flex min-w-0 flex-col">
                      <span className="text-sm font-medium">{p.name}</span>
                      <span className="text-xs text-muted">
                        {p.kind} · {p.setup}
                      </span>
                    </div>
                    {have.has(p.name) ? (
                      <Badge tone="good">added</Badge>
                    ) : (
                      <form action={addStarterPuzzle}>
                        <input
                          type="hidden"
                          name="worldId"
                          value={ctx.worldId}
                        />
                        <input type="hidden" name="key" value={p.key} />
                        <button
                          className="min-h-11 shrink-0 rounded border sm:min-h-9 border-border px-2 text-xs hover:bg-surface-2"
                          aria-label={`Add ${p.name}`}
                        >
                          Add
                        </button>
                      </form>
                    )}
                  </li>
                ))}
              </ul>
            </details>
          </Section>
        </div>
      </div>
    </div>
  );
}
