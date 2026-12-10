import Link from "next/link";
import { Card, CardBody, CardHeader, CardPart } from "@/components/ui/card-parts";
import type { StoryRow } from "@/features/sessions/prep";
import { addStarterPuzzle, reinforceHint } from "./actions";
import { ClueMap } from "./clue-map";
import { HintLadder } from "./hint-ladder";
import { conclusionCheck, foreshadowLedger, hintLadder } from "./living";
import { STARTER_PUZZLES } from "./puzzles";
import { ClueAi, ConclusionAi, PuzzleAi } from "./ai-spots";
import { AddForm, Badge, Empty, lore, Section, Status, type Ctx } from "./ui";
import { PencilIcon } from "@/features/ai/field-ai";
import { editHref } from "@/lib/back-path";

/** An always-there Edit link for a conclusion or clue (review #503). */
function EditLink({ ctx, id, name }: { ctx: Ctx; id: string; name: string }) {
  return (
    <Link href={editHref(ctx.worldId, id, `/w/${ctx.worldId}/c/${ctx.campaignId}/story/mysteries`)} aria-label={`Edit ${name}`} title="Edit" className="inline-flex min-h-9 shrink-0 items-center gap-1 rounded-md px-1.5 text-xs font-medium text-muted hover:bg-surface-2 hover:text-accent">
      <PencilIcon /> Edit
    </Link>
  );
}

/** Three-clue checker, foreshadowing ledger and puzzle library (F-03.05, F-03.07, F-03.10). */
export function MysteriesBoard({ ctx, rows, current, preview = false }: { ctx: Ctx; rows: StoryRow[]; current: number; /** Dev previews: canned AI options. */ preview?: boolean }) {
  const conclusions = conclusionCheck(rows);
  const clues = rows.filter((r) => r.type === "clue");
  const hints = foreshadowLedger(rows, current);
  const puzzles = rows.filter((r) => r.type === "puzzle");
  const names = new Map(rows.map((r) => [r.id, r.name]));
  const have = new Set(puzzles.map((p) => p.name));
  const low = conclusions.filter((c) => c.warn).length;

  return (
    <div className="flex flex-col gap-8">
      <Section
        id="conclusions"
        title="Conclusions (three-clue check)"
        hint="What the players must figure out. Each needs at least three clues they could still find."
        actions={low > 0 ? <Badge tone="warn">{low} below three clues</Badge> : undefined}
      >
        <AddForm ctx={ctx} type="conclusion" placeholder="The players must figure out… e.g. Ysolde set the fire" />
        <ConclusionAi
          worldId={ctx.worldId}
          campaignId={ctx.campaignId}
          conclusions={conclusions.map((c) => c.name)}
          threads={rows.filter((r) => r.type === "thread" && r.status !== "resolved" && r.status !== "dropped").map((r) => r.name)}
          preview={preview}
        />
        {conclusions.length === 0 && <Empty>No conclusions yet.</Empty>}
        <ul className="flex flex-col gap-2">
          {conclusions.map((c) => (
            <li key={c.id}>
              <Card label={c.name} warn={c.warn}>
              <CardHeader
                title={<Link href={lore(ctx, c.id)} className="hover:underline">{c.name}</Link>}
                type={<Badge>conclusion</Badge>}
                badges={
                  <Badge tone={c.status === "reached" ? "good" : c.warn ? "warn" : "accent"}>
                    {c.reachable} reachable · {c.found} found
                  </Badge>
                }
                right={
                  <span className="flex items-center gap-1">
                    <EditLink ctx={ctx} id={c.id} name={c.name} />
                    <Status row={c} />
                  </span>
                }
              />
              <CardBody>
              {c.warn && (
                <p className="text-xs text-warn">
                  Add {3 - c.reachable} more clue{3 - c.reachable === 1 ? "" : "s"}, or have a villain act and drop one (proactive clue).
                </p>
              )}
              <CardPart label="Clues">
              <ul className="flex flex-col gap-1 text-sm">
                {clues
                  .filter((k) => k.fields.conclusion === c.id)
                  .map((k) => (
                    <li key={k.id} className="flex items-center justify-between gap-2">
                      <Link href={lore(ctx, k.id)} className={k.status === "found" ? "text-muted line-through" : k.status === "lost" ? "text-muted" : "hover:underline"}>
                        {k.name}
                        {k.fields.where && <span className="text-xs text-muted"> · {k.fields.where}</span>}
                      </Link>
                      <span className="flex shrink-0 items-center gap-1">
                        <EditLink ctx={ctx} id={k.id} name={k.name} />
                        <Status row={k} />
                      </span>
                    </li>
                  ))}
              </ul>
              <AddForm ctx={ctx} type="clue" placeholder="A clue that points here" small fields={{ conclusion: c.id }} />
              {c.warn && (
                <ClueAi
                  worldId={ctx.worldId}
                  campaignId={ctx.campaignId}
                  conclusion={{ id: c.id, name: c.name, summary: c.summary ?? "" }}
                  clues={clues.filter((k) => k.fields.conclusion === c.id).map((k) => k.name + (k.fields.where ? ` (${k.fields.where})` : ""))}
                  preview={preview}
                />
              )}
              </CardPart>
              </CardBody>
              </Card>
            </li>
          ))}
        </ul>
      </Section>

      <Section id="clue-map" title="Clue map" hint="Where each clue sits and what it leads to. Green = found, dashed = lost.">
        <ClueMap rows={rows} />
      </Section>

      <Section id="foreshadow" title="Foreshadowing" hint={`Hints you planted and what they set up. Stale after 4 sessions without a mention. This is session ${current}.`}>
        <AddForm ctx={ctx} type="foreshadow" placeholder="A hint you planted, e.g. The bay smells of iron" fields={{ planted_in: String(current) }} />
        {hints.length === 0 && <Empty>Nothing planted yet.</Empty>}
        <ul className="flex flex-col gap-2">
          {hints.map((h) => (
            <li key={h.id} className={`flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-surface p-3 ${h.stale ? "border-warn" : "border-border"}`}>
              <div className="flex min-w-0 flex-col">
                <Link href={lore(ctx, h.id)} className="font-medium hover:underline">
                  {h.name}
                </Link>
                <span className="text-xs text-muted">
                  {h.fields.planted_in ? `planted s${h.fields.planted_in}` : "not dated"}
                  {h.fields.reinforced_in && ` · again s${h.fields.reinforced_in}`}
                  {h.fields.sets_up && names.get(h.fields.sets_up) && ` · sets up ${names.get(h.fields.sets_up)}`}
                  {h.stale && <span className="font-medium text-warn"> · stale</span>}
                </span>
              </div>
              <span className="flex items-center gap-2">
                {(h.status === "planted" || h.status === "reinforced") && (
                  <form action={reinforceHint}>
                    <input type="hidden" name="id" value={h.id} />
                    <input type="hidden" name="session" value={current} />
                    <button className="min-h-11 rounded border sm:min-h-9 border-border px-2 text-xs hover:bg-surface-2">Mentioned again</button>
                  </form>
                )}
                <Status row={h} />
              </span>
            </li>
          ))}
        </ul>
      </Section>

      <Section id="puzzles" title="Puzzles" hint="Hints reveal one at a time. Edit a puzzle to attach a handout or change hints.">
        {puzzles.length === 0 && <Empty>No puzzles yet. Add one from the starter library below.</Empty>}
        <ul className="grid gap-3 md:grid-cols-2">
          {puzzles.map((p) => (
            <li key={p.id} className="flex">
              <Card label={p.name} className="w-full">
                <CardHeader title={<Link href={lore(ctx, p.id)} className="hover:underline">{p.name}</Link>} type={p.fields.kind && <Badge>{p.fields.kind}</Badge>} right={<Status row={p} />} />
                <CardBody>
                  {p.fields.setup && <CardPart label="Setup"><p>{p.fields.setup}</p></CardPart>}
                  <CardPart label="Hints">
                    <HintLadder name={p.name} hints={hintLadder(p)} solution={p.fields.solution} failForward={p.fields.fail_forward} />
                    <PuzzleAi worldId={ctx.worldId} campaignId={ctx.campaignId} puzzle={{ id: p.id, name: p.name, summary: p.summary ?? "", fields: p.fields as Record<string, string> }} />
                  </CardPart>
                </CardBody>
              </Card>
            </li>
          ))}
        </ul>
        <details className="rounded-lg border border-border bg-surface-2 p-3">
          <summary className="cursor-pointer text-sm font-medium">Starter library ({STARTER_PUZZLES.length} puzzles)</summary>
          <ul className="mt-3 grid gap-2 md:grid-cols-2">
            {STARTER_PUZZLES.map((p) => (
              <li key={p.key} className="flex items-start justify-between gap-2 rounded-md border border-border bg-surface p-2">
                <div className="flex min-w-0 flex-col">
                  <span className="text-sm font-medium">{p.name}</span>
                  <span className="text-xs text-muted">{p.kind} · {p.setup}</span>
                </div>
                {have.has(p.name) ? (
                  <Badge tone="good">added</Badge>
                ) : (
                  <form action={addStarterPuzzle}>
                    <input type="hidden" name="worldId" value={ctx.worldId} />
                    <input type="hidden" name="key" value={p.key} />
                    <button className="min-h-11 shrink-0 rounded border sm:min-h-9 border-border px-2 text-xs hover:bg-surface-2" aria-label={`Add ${p.name}`}>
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
  );
}
