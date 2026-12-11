import { plainText } from "@/lib/markdown";
import Link from "next/link";
import { CardPart } from "@/components/ui/card-parts";
import { editHref } from "@/lib/back-path";
import { TypeBadge } from "@/features/lore/mention-textarea";
import type { StoryRow } from "@/features/sessions/prep";
import { setHook } from "./actions";
import { AutoSelect } from "./auto-select";
import { ArcsSheet } from "./arcs-sheet";
import { ARC_STAGES, ARC_TYPES, leadingQuestion, pcArcs, plainMentions, stageIndex, type PcArc } from "./arcs";
import { parseHooks, spotlight, type SpotlightEvent } from "./living";
import { AddForm, Badge, Empty, lore, Section, Status, type Ctx } from "./ui";

type Ref = { id: string; name: string; type: string };
const HOOK_STATES = ["unused", "planted", "in play", "paid off"] as const;

/**
 * Character arcs, pick C2 (card #568, Dec 11): one PC at a time with all their arcs stacked, then hooks,
 * big moments and a question for the player; spotlight and the arcs sheet below. PC dossiers (F-03.02, F-03.08).
 */
export function CharactersBoard({
  ctx,
  rows,
  events,
  sessions,
  links,
  preview = false,
  pick,
  base = "",
}: {
  ctx: Ctx;
  /** The PC shown (?pc=). */
  pick?: string;
  /** This page's path, for the PC chips. */
  base?: string;
  /** Dev previews: canned AI options. */
  preview?: boolean;
  rows: StoryRow[];
  events: SpotlightEvent[];
  sessions: number[];
  links: Record<string, Ref[]>;
}) {
  const pcs = rows.filter((r) => r.type === "pc");
  const moments = rows.filter((r) => r.type === "moment");
  const spot = spotlight(pcs, events, sessions, 4);
  const recent = [...new Set(sessions)].sort((a, b) => a - b).slice(-4);
  const max = Math.max(1, ...spot.flatMap((s) => s.perSession));
  const pcLinked = (pc: string) => [
    ...(links[pc] ?? []),
    ...rows.filter((r) => r.type === "npc" && r.fields.pc_link === pc && !(links[pc] ?? []).some((l) => l.id === r.id)),
  ];

  const chosen = pcs.find((p) => p.id === pick) ?? pcs[0];
  const href = (id: string) => `${base}?pc=${id}`;
  const back = chosen ? href(chosen.id) : base;

  return (
    <div className="flex flex-col gap-8">
      {pcs.length === 0 ? (
        <Empty>No PCs yet. Add them on the Players page or in the Wiki.</Empty>
      ) : (
        <div className="flex flex-col gap-4">
          {/* Pick C2 (Carter, Dec 11): one PC at a time, chosen from a row of chips that fits 6-7 PCs. */}
          <nav aria-label="Player characters" className="flex flex-wrap gap-2">
            {pcs.map((pc) => {
              const arcs = pcArcs(pc, rows);
              const unset = arcs.length === 0 || arcs.some((a) => !a.question);
              const due = spot.find((x) => x.pc.id === pc.id)?.needsMoment;
              const on = pc.id === chosen?.id;
              return (
                <Link
                  key={pc.id}
                  href={href(pc.id)}
                  scroll={false}
                  aria-current={on ? "page" : undefined}
                  className={`inline-flex min-h-11 items-center gap-2 rounded-full border py-1 pr-3 pl-1 text-sm sm:min-h-10 ${on ? "border-accent bg-accent-soft font-semibold" : "border-border bg-surface hover:bg-surface-2"}`}
                >
                  <Avatar name={pc.name} />
                  <span>{pc.name.split(" ")[0]}</span>
                  {arcs.length > 1 && <span className="text-xs text-muted" title={`${arcs.length} arcs`}>{arcs.length}</span>}
                  {unset && <span className="size-2 rounded-full bg-warn" title="An arc isn't set up yet" />}
                  {due && <span className="sr-only">needs a moment</span>}
                </Link>
              );
            })}
          </nav>
          {chosen && (
            <PcPanel
              key={chosen.id}
              ctx={ctx}
              pc={chosen}
              arcs={pcArcs(chosen, rows)}
              moments={moments.filter((m) => m.fields.pc === chosen.id)}
              world={pcLinked(chosen.id).filter((w) => w.type !== "pc_arc")}
              due={!!spot.find((x) => x.pc.id === chosen.id)?.needsMoment}
              back={back}
            />
          )}
        </div>
      )}

      <Section id="spotlight" title="Spotlight" hint={recent.length ? `Moments per PC, sessions ${recent.join(", ")}: Run screen log plus debrief spotlight ticks.` : "Appears after the first played session. Log moments from the Run screen."}>
        {spot.length > 0 && (
          <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {spot.map((s) => (
              <li key={s.pc.id} className={`flex items-center gap-3 rounded-lg border p-3 ${s.needsMoment ? "border-warn" : "border-border"} bg-surface`}>
                <span className="w-24 truncate text-sm font-medium">{s.pc.name}</span>
                <span className="flex h-8 flex-1 items-end gap-1" aria-label={`${s.pc.name}: ${s.perSession.join(", ")} moments`} role="img">
                  {s.perSession.map((n, i) => (
                    <span key={i} className="flex-1 rounded-t bg-accent" style={{ height: `${Math.max(6, (n / max) * 100)}%`, opacity: n ? 1 : 0.25 }} />
                  ))}
                </span>
                {s.needsMoment ? <Badge tone="warn">needs a moment</Badge> : <span className="w-6 text-right text-xs text-muted">{s.total}</span>}
              </li>
            ))}
          </ul>
        )}
      </Section>

      <Section id="arcs-sheet" title="Character arcs sheet" hint="Every PC's first arc on one table: an external obstacle paired with an internal struggle. Prep step 2 reads this sheet." dm>
        <ArcsSheet ctx={ctx} pcs={pcs} preview={preview} needsMoment={new Set(spot.filter((s) => s.needsMoment).map((s) => s.pc.id))} />
      </Section>
    </div>
  );
}

/** First letter on a coloured disc; the colour comes from the name so it stays the same. */
export function Avatar({ name, large }: { name: string; large?: boolean }) {
  const hue = [...name].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 360, 7);
  return (
    <span aria-hidden className={`grid shrink-0 place-items-center rounded-full font-semibold text-white ${large ? "size-12 text-lg" : "size-8 text-sm"}`} style={{ background: `hsl(${hue} 38% 38%)` }}>
      {name.trim().charAt(0).toUpperCase()}
    </span>
  );
}

/** The arc's five stages as a track: done ones filled, the current one marked. */
export function StageTrack({ stage, small }: { stage: string; small?: boolean }) {
  const at = stage ? stageIndex(stage) : -1;
  return (
    <ol aria-label={stage ? `Stage: ${stage}` : "Stage not set"} className={`grid grid-cols-5 ${small ? "w-24 gap-0.5" : "gap-1"}`}>
      {ARC_STAGES.map((s, i) => (
        <li key={s} className="flex flex-col gap-1">
          <span className={`rounded-full ${small ? "h-1.5" : "h-2"} ${i < at || stage === "done" ? "bg-good" : i === at ? "bg-accent" : "bg-surface-2 ring-1 ring-border ring-inset"}`} />
          {!small && <span className={`hidden text-[11px] leading-tight sm:block ${i === at ? "font-semibold text-accent" : "text-muted"}`}>{s}</span>}
        </li>
      ))}
    </ol>
  );
}

function PcPanel({ ctx, pc, arcs, moments, world, due, back }: { ctx: Ctx; pc: StoryRow; arcs: PcArc[]; moments: StoryRow[]; world: Ref[]; due: boolean; back: string }) {
  const hooks = parseHooks(pc.fields.hooks);
  const first = arcs[0];
  const missing = !first ? "both" : !first.obstacle && !first.struggle ? "both" : !first.obstacle ? "obstacle" : !first.struggle ? "struggle" : null;
  const ask = leadingQuestion(missing, pc.name.length + arcs.length);
  return (
    <article aria-label={pc.name} className="flex flex-col gap-5 rounded-xl border border-border bg-surface p-4 sm:p-5">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <Avatar name={pc.name} large />
        <div className="flex min-w-0 basis-48 flex-1 flex-col">
          <Link href={lore(ctx, pc.id)} className="text-xl font-semibold hover:underline">
            {pc.name}
          </Link>
          <span className="text-sm text-muted">
            {[pc.summary, pc.fields.player && `played by ${pc.fields.player}`, `${arcs.length} arc${arcs.length === 1 ? "" : "s"}`].filter(Boolean).join(" · ")}
          </span>
        </div>
        <div className="flex items-center gap-2">
          {due && <Badge tone="warn">needs a moment</Badge>}
          <Status row={pc} />
          <Link href={editHref(ctx.worldId, pc.id, back)} className="text-sm text-accent hover:underline">
            Edit PC
          </Link>
        </div>
      </div>

      {arcs.length === 0 && <p className="text-sm text-muted">No arc yet. Add one below, or fill in the arcs sheet further down.</p>}
      <ul aria-label={`${pc.name} arcs`} className="flex flex-col gap-3">
        {arcs.map((a, i) => (
          <li key={a.id} className={`flex flex-col gap-3 rounded-lg border p-4 ${i === 0 ? "border-accent" : "border-border"} ${a.status === "done" || a.status === "on hold" ? "opacity-75" : ""}`}>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold uppercase tracking-wide text-muted">Arc {i + 1}</span>
              {a.type && <Badge tone="dm">{ARC_TYPES[a.type].label}</Badge>}
              {a.status !== "active" && <Badge>{a.status}</Badge>}
              <span className="ml-auto flex items-center gap-2 text-xs text-muted">
                {a.stage || "stage not set"}
                <Link href={editHref(ctx.worldId, a.editId, back)} aria-label={`Edit arc ${i + 1} of ${pc.name}`} className="font-semibold text-accent hover:underline">
                  Edit
                </Link>
              </span>
            </div>
            <p className="story text-[17px] leading-snug">{a.question || <span className="text-sm text-warn">No arc question yet. Edit the arc to add one.</span>}</p>
            <StageTrack stage={a.stage} />
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="flex flex-col gap-0.5">
                <span className="text-xs font-semibold uppercase tracking-wide text-muted">In the world</span>
                <span className="text-sm">{a.obstacle ? plainMentions(a.obstacle) : <span className="text-muted">Not set</span>}</span>
              </div>
              <div className="flex flex-col gap-0.5">
                <span className="text-xs font-semibold uppercase tracking-wide text-muted">Inside them</span>
                <span className="text-sm">{a.struggle ? plainMentions(a.struggle) : <span className="text-muted">Not set</span>}</span>
              </div>
            </div>
            {a.hook && (
              <p className="text-sm">
                <span className="mr-2 text-xs font-semibold uppercase tracking-wide text-muted">Next hook</span>
                {plainMentions(a.hook)}
              </p>
            )}
          </li>
        ))}
      </ul>
      <div className="flex flex-col gap-1">
        <span className="text-xs font-semibold text-muted">Another arc for {pc.name.split(" ")[0]}</span>
        <AddForm ctx={ctx} type="pc_arc" placeholder={`e.g. ${pc.name.split(" ")[0]} and the old crew`} small fields={{ pc: pc.id, arc_stage: "inciting incident" }} />
      </div>

      <div className="grid gap-5 md:grid-cols-2">
        <CardPart label="Backstory hooks">
          {hooks.length === 0 ? (
            <p className="text-sm text-muted">None yet. Edit the PC to list them.</p>
          ) : (
            <ul className="flex flex-col gap-1 text-sm" aria-label={`${pc.name} backstory hooks`}>
              {hooks.map((h, i) => (
                <li key={i} className="flex items-center justify-between gap-2">
                  <span className={h.status === "paid off" ? "text-muted line-through" : ""}>{h.text}</span>
                  <form action={setHook}>
                    <input type="hidden" name="id" value={pc.id} />
                    <input type="hidden" name="index" value={i} />
                    <AutoSelect name="status" value={h.status} options={HOOK_STATES} label={`Hook status: ${h.text}`} />
                  </form>
                </li>
              ))}
            </ul>
          )}
        </CardPart>
        <CardPart label="Big moments">
          {moments.map((m) => (
            <div key={m.id} className="flex items-center justify-between gap-2 text-sm">
              <Link href={lore(ctx, m.id)} className="hover:underline">
                ★ {m.name}
              </Link>
              <Status row={m} />
            </div>
          ))}
          <AddForm ctx={ctx} type="moment" placeholder="A big emotional moment for this PC" small fields={{ pc: pc.id }} />
        </CardPart>
      </div>

      <div className="flex flex-col gap-1 rounded-lg bg-surface-2 px-4 py-3 sm:flex-row sm:items-baseline sm:gap-3">
        <span className="shrink-0 text-xs font-bold uppercase tracking-wide text-accent">Ask {pc.fields.player || "the player"} before next session</span>
        <span className="text-sm">{ask}</span>
      </div>

      {(pc.fields.enjoys || pc.fields.include || world.length > 0 || pc.fields.goals) && (
        <div className="grid gap-5 md:grid-cols-2">
          {(pc.fields.enjoys || pc.fields.include || pc.fields.goals) && (
            <CardPart label="At the table">
              <p className="text-xs text-muted">
                {pc.fields.goals && <>Wants {plainText(pc.fields.goals)}. </>}
                {pc.fields.enjoys && <>Enjoys {pc.fields.enjoys}. </>}
                {pc.fields.include}
              </p>
            </CardPart>
          )}
          {world.length > 0 && (
            <CardPart label="In the world">
              <div className="flex flex-wrap gap-1">
                {world.map((w) => (
                  <Link key={w.id} href={lore(ctx, w.id)} className="inline-flex items-center gap-1 rounded border border-border px-1.5 py-0.5 text-xs hover:bg-surface-2">
                    <TypeBadge type={w.type} /> {w.name}
                  </Link>
                ))}
              </div>
            </CardPart>
          )}
        </div>
      )}
    </article>
  );
}
