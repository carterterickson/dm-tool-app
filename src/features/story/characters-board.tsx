import { plainText } from "@/lib/markdown";
import Link from "next/link";
import { TypeBadge } from "@/features/lore/mention-textarea";
import type { StoryRow } from "@/features/sessions/prep";
import { setHook } from "./actions";
import { AutoSelect } from "./auto-select";
import { ArcsSheet } from "./arcs-sheet";
import { ARC_TYPES, arcView, plainMentions } from "./arcs";
import { nextHook, parseHooks, spotlight, type SpotlightEvent } from "./living";
import { AddForm, Badge, Empty, lore, Section, Status, type Ctx } from "./ui";

type Ref = { id: string; name: string; type: string };
const HOOK_STATES = ["unused", "planted", "in play", "paid off"] as const;

/** PC dossiers, arc tracks, hooks, big moments and spotlight (F-03.02, F-03.08). */
export function CharactersBoard({
  ctx,
  rows,
  events,
  sessions,
  links,
}: {
  ctx: Ctx;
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

  return (
    <div className="flex flex-col gap-8">
      <Section id="arcs-sheet" title="Character Arcs sheet" hint="Each PC gets an external obstacle paired with an internal struggle. Prep step 2 reads this sheet." dm>
        <ArcsSheet ctx={ctx} pcs={pcs} needsMoment={new Set(spot.filter((s) => s.needsMoment).map((s) => s.pc.id))} />
      </Section>

      <Section id="spotlight" title="Spotlight" hint={recent.length ? `Moments per PC, sessions ${recent.join(", ")}: cockpit log plus debrief spotlight ticks.` : "Appears after the first played session. Log moments from the cockpit."}>
        {spot.length === 0 ? (
          <Empty>No PCs yet. Add them on the Threads and secrets tab or in Lore.</Empty>
        ) : (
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

      <Section id="dossiers" title="Characters" hint="Dossier, arc and hooks for each PC. Edit a PC to fill in goals, fears, ties and hooks.">
        <div className="grid gap-3 lg:grid-cols-2">
          {pcs.map((pc) => {
            const hooks = parseHooks(pc.fields.hooks);
            const arc = arcView(pc);
            const next = nextHook(pc);
            const mine = moments.filter((m) => m.fields.pc === pc.id);
            const world = pcLinked(pc.id);
            const s = spot.find((x) => x.pc.id === pc.id);
            return (
              <article key={pc.id} className="flex flex-col gap-3 rounded-lg border border-border bg-surface p-3" aria-label={pc.name}>
                <header className="flex flex-wrap items-start justify-between gap-2">
                  <div className="flex flex-col">
                    <Link href={lore(ctx, pc.id)} className="text-base font-semibold hover:underline">
                      {pc.name}
                    </Link>
                    <span className="text-xs text-muted">
                      {[pc.summary, pc.fields.player && `played by ${pc.fields.player}`].filter(Boolean).join(" · ")}
                    </span>
                  </div>
                  <div className="flex items-center gap-1">
                    {s?.needsMoment && <Badge tone="warn">needs a moment</Badge>}
                    <Status row={pc} />
                  </div>
                </header>
                <dl className="grid grid-cols-[6rem_1fr] gap-x-2 gap-y-1 text-sm">
                  {[["Goals", pc.fields.goals], ["Flaw", pc.fields.fears], ["Ties", pc.fields.ties]].map(([k, v]) =>
                    v ? (
                      <div key={k} className="contents">
                        <dt className="text-muted">{k}</dt>
                        <dd>{plainText(v)}</dd>
                      </div>
                    ) : null,
                  )}
                </dl>
                <div className="flex flex-col gap-1 rounded-md border border-dm-only-line bg-dm-only-soft p-2 text-sm">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-semibold text-dm-only uppercase">Arc</span>
                    {arc.type && <Badge tone="dm">{ARC_TYPES[arc.type].label}</Badge>}
                    {arc.stage && <Badge tone="dm">{arc.stage}</Badge>}
                  </div>
                  {arc.obstacle && <p className="text-xs"><span className="font-semibold">Obstacle:</span> {plainMentions(arc.obstacle)}</p>}
                  <p>{pc.fields.arc_question || <span className="text-muted">No arc question yet.</span>}</p>
                  {pc.fields.payoff && <p className="text-xs text-muted">Payoff: {pc.fields.payoff}</p>}
                  {next && (
                    <p className="text-xs">
                      <span className="font-semibold">Next hook:</span> {next.text}
                    </p>
                  )}
                </div>
                {hooks.length > 0 && (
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
                {(pc.fields.enjoys || pc.fields.include) && (
                  <p className="text-xs text-muted">
                    {pc.fields.enjoys && <>Enjoys {pc.fields.enjoys}. </>}
                    {pc.fields.include}
                  </p>
                )}
                <div className="flex flex-col gap-1">
                  <span className="text-xs font-semibold text-muted uppercase">Big moments</span>
                  {mine.map((m) => (
                    <div key={m.id} className="flex items-center justify-between gap-2 text-sm">
                      <Link href={lore(ctx, m.id)} className="hover:underline">
                        ★ {m.name}
                      </Link>
                      <Status row={m} />
                    </div>
                  ))}
                  <AddForm ctx={ctx} type="moment" placeholder="A big emotional moment for this PC" small fields={{ pc: pc.id }} />
                </div>
                {world.length > 0 && (
                  <div className="flex flex-wrap gap-1">
                    {world.map((w) => (
                      <Link key={w.id} href={lore(ctx, w.id)} className="inline-flex items-center gap-1 rounded border border-border px-1.5 py-0.5 text-xs hover:bg-surface-2">
                        <TypeBadge type={w.type} /> {w.name}
                      </Link>
                    ))}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      </Section>
    </div>
  );
}
