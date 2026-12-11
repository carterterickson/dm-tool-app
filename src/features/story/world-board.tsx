import Link from "next/link";
import type { StoryRow } from "@/features/sessions/prep";
import { frontKindGroups, ownKinds } from "./front-kinds";
import { GroupedSelect } from "@/components/ui/grouped-select";
import { stepPortent } from "./actions";
import { clockView, factionGoalClock, frontView, type FrontView } from "./living";
import { ARCHETYPE_HINT, factionGoals, plainMentions, trackerWarnings } from "./arcs";
import { RumorRoller } from "./rumor-roller";
import { AddForm, Badge, ClockCard, ClockPie, Empty, lore, Section, Status, type Ctx } from "./ui";
import { RenownBoard } from "@/features/renown/renown-board";
import { WorldTurn } from "./world-turn";
import { FactionClockPicker } from "./faction-clock";
import { Card, CardBody, CardFooter, CardHeader, CardPart } from "@/components/ui/card-parts";

const pick = "min-h-11 sm:min-h-9 max-w-[45%] shrink-0 rounded-md border border-border bg-surface px-2 text-base text-text sm:text-sm";
const ATT: Record<string, "bad" | "warn" | "muted" | "good" | "accent"> = { hostile: "bad", wary: "warn", neutral: "muted", friendly: "good", allied: "accent" };

/**
 * Living world (WS-07): fronts, clocks, factions, situations, world turn, rumors and the turn log.
 * `view` splits it in two pages (layout pick, Dec 6 2026): "turn" is the world turn with a summary of
 * the world beside it and the log under it; "trackers" holds everything you edit. No view shows it all.
 */
export function WorldBoard({ ctx, rows, preview, aiFlavor, view }: { ctx: Ctx; rows: StoryRow[]; preview?: boolean; aiFlavor?: boolean; view?: "turn" | "trackers" }) {
  const of = (t: string) => rows.filter((r) => r.type === t);
  const byId = new Map(rows.map((r) => [r.id, r]));
  const fronts = of("front").map(frontView);
  const clocks = of("clock");
  const factions = of("faction");
  const situations = of("situation");
  const events = of("event");
  const turns = [...new Set(events.map((e) => Number(e.fields.turn) || 0))].sort((a, b) => b - a);
  const places = of("location").map((p) => ({ id: p.id, name: p.name }));
  const agendas = of("npc").filter((n) => n.fields.agenda === "yes");
  const goalIds = new Set(factions.map((f) => factionGoalClock(f, clocks)?.id).filter(Boolean));
  const otherClocks = clocks.filter((c) => !goalIds.has(c.id));

  return (
    <div className="flex flex-col gap-8">
      {view === "turn" ? (
        <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-5 lg:grid-cols-[minmax(0,1fr)_21rem]">
          <div className="flex min-w-0 flex-col gap-6">
            <WorldTurn worldId={ctx.worldId} campaignId={ctx.campaignId} input={{ factions, fronts, clocks, situations, npcs: agendas, places: places.map((p) => p.id) }} preview={preview} flavor={aiFlavor} />
            <Section id="log" title="Turn log">
              {turns.length === 0 && <Empty>No world turns yet.</Empty>}
              {turns.map((t) => (
                <div key={t} className="flex flex-col gap-1">
                  <h3 className="text-sm font-semibold">
                    {t ? `Turn ${t}` : "Other events"}
                    {events.find((e) => Number(e.fields.turn) === t && e.fields.when)?.fields.when && (
                      <span className="font-normal text-muted"> · {events.find((e) => Number(e.fields.turn) === t && e.fields.when)!.fields.when}</span>
                    )}
                  </h3>
                  <ul className="flex flex-col gap-1 border-l-2 border-border pl-3 text-sm">
                    {events
                      .filter((e) => (Number(e.fields.turn) || 0) === t)
                      .map((e) => (
                        <li key={e.id} className="flex items-center justify-between gap-2">
                          <Link href={lore(ctx, e.id)} className="hover:underline">{e.name}</Link>
                          <Badge tone={e.status === "secret" ? "dm" : e.status === "rumored" ? "accent" : "muted"}>{e.status}</Badge>
                        </li>
                      ))}
                  </ul>
                </div>
              ))}
            </Section>
          </div>
          <WorldNow ctx={ctx} clocks={clocks} fronts={fronts} agendas={agendas} situations={situations} owner={(id) => byId.get(id ?? "")?.name} />
        </div>
      ) : (
        !view && (
          <>
            <Section id="turn" title="World turn" hint="Run it between sessions. Nothing changes until you approve the events.">
              <WorldTurn worldId={ctx.worldId} campaignId={ctx.campaignId} input={{ factions, fronts, clocks, situations, npcs: agendas, places: places.map((p) => p.id) }} preview={preview} flavor={aiFlavor} />
            </Section>
          </>
        )
      )}
      {view !== "turn" && (
        <>
      <Section id="factions" title="Factions" hint="Each faction's goal clock, its goals (two short serve the mid, which serves the long) and its strength. The world turn reads this." dm>
        {factions.length === 0 && <Empty>No factions yet. Add them in Lore.</Empty>}
        {trackerWarnings(factions).map((w) => (
          <p key={w} className="rounded-md border border-warn px-3 py-2 text-sm text-warn">
            {w}
          </p>
        ))}
        <div className="grid items-start gap-3 md:grid-cols-2 xl:grid-cols-3">
          {factions.map((f) => {
            const goal = factionGoalClock(f, clocks);
            const g = factionGoals(f);
            const top = f.fields.role === "antagonist" ? "border-t-bad" : f.fields.role === "ally" ? "border-t-good" : "border-t-accent";
            return (
              <article key={f.id} aria-label={f.name} className={`flex min-w-0 flex-col gap-3 rounded-lg border border-t-4 border-border bg-surface p-4 ${top}`}>
                <div className="flex flex-col gap-0.5">
                  <div className="flex items-start gap-2">
                    <Link href={lore(ctx, f.id)} className="min-w-0 flex-1 text-base font-semibold leading-snug hover:underline">
                      {f.name}
                    </Link>
                    {f.fields.attitude && <Badge tone={ATT[f.fields.attitude] ?? "muted"}>{f.fields.attitude}</Badge>}
                  </div>
                  {(f.fields.archetype || f.fields.role || f.fields.area) && (
                    <span className="text-xs text-muted">{[f.fields.archetype, f.fields.role, f.fields.area && `in ${plainMentions(f.fields.area)}${f.fields.expand ? `, expanding into ${plainMentions(f.fields.expand)}` : ""}`].filter(Boolean).join(" · ")}</span>
                  )}
                </div>
                {goal ? (
                  <ClockCard ctx={ctx} clock={goal} />
                ) : (
                  <div className="flex flex-col gap-1 rounded-lg bg-surface-2 p-3">
                    <p className="text-xs text-muted">No goal clock yet. A clock shows how close they are to their goal.</p>
                    <FactionClockPicker factionId={f.id} factionName={f.name} campaignId={ctx.campaignId} current={undefined} clocks={clocks.map((c) => ({ id: c.id, name: c.name }))} />
                  </div>
                )}
                <div className="flex flex-col gap-1">
                  <span className="text-xs font-semibold uppercase tracking-wide text-muted">Goals</span>
                  <ol aria-label={`${f.name} goals`} className="flex flex-col gap-1 text-sm">
                    {(
                      [
                        ["Long", g.long, ""],
                        ["Mid", g.mid, "pl-3"],
                        ["Short", g.short[0], "pl-6"],
                        ["Short", g.short[1], "pl-6"],
                      ] as const
                    ).map(([k, v, pad], i) => (
                      <li key={i} className={`flex items-baseline gap-2 ${pad}`}>
                        <span className="w-10 shrink-0 text-[11px] font-semibold uppercase text-muted">{k}</span>
                        {v ? <span className={i === 0 ? "font-semibold" : ""}>{plainMentions(v)}</span> : <span className="text-muted">Not set</span>}
                      </li>
                    ))}
                  </ol>
                  {f.fields.archetype && ARCHETYPE_HINT[f.fields.archetype] && !g.long && <p className="text-xs text-muted">Tip: {ARCHETYPE_HINT[f.fields.archetype]}</p>}
                </div>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted" title="How strong they are">
                  {(
                    [
                      ["Power", f.fields.power],
                      ["Wealth", f.fields.wealth],
                      ["Cunning", f.fields.cunning],
                      ["Reach", f.fields.reach],
                    ] as const
                  ).map(([k, v]) => (
                    <span key={k}>
                      {k} <b className="text-text">{v || "–"}</b>
                    </span>
                  ))}
                </div>
                <div className="mt-auto flex flex-wrap items-center gap-2 border-t border-border pt-3">
                  {goal && <FactionClockPicker factionId={f.id} factionName={f.name} campaignId={ctx.campaignId} current={goal.id} clocks={clocks.map((c) => ({ id: c.id, name: c.name }))} />}
                  <Link href={`${lore(ctx, f.id)}/edit`} aria-label={`Edit faction ${f.name}`} className="inline-flex min-h-9 items-center rounded-md border border-border px-3 text-xs font-semibold text-text hover:bg-surface-2">
                    Edit faction
                  </Link>
                </div>
              </article>
            );
          })}
        </div>
      </Section>

      {/* Carter's note (Dec 11): Other clocks is always as tall as its neighbour; empty space if few, scroll if many. */}
      <div className="grid gap-4 lg:grid-cols-2">
        <section aria-labelledby="clocks-h" className="relative flex min-h-72 flex-col gap-3 rounded-lg border border-border bg-surface p-4">
          <div className="flex flex-col gap-3 lg:absolute lg:inset-4">
            <div>
              <h2 id="clocks-h" className="text-lg font-semibold">
                Other clocks
              </h2>
              <p className="text-sm text-muted">Tick from here or the Run screen. A full clock becomes a world event.</p>
            </div>
            <AddForm ctx={ctx} type="clock" placeholder="What is advancing, e.g. Ritual of the Deep" small>
              <label className="sr-only" htmlFor="clock-seg">
                Segments
              </label>
              <select id="clock-seg" name="f_segments" defaultValue="6" className={pick}>
                {["4", "6", "8", "10", "12"].map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
              <input type="hidden" name="f_filled" value="0" />
            </AddForm>
            <div aria-label="Clocks" role="list" className="flex max-h-96 min-h-0 flex-1 flex-col gap-2 overflow-y-auto lg:max-h-none">
              {otherClocks.length === 0 && <p className="text-sm text-muted">No other clocks. Faction goal clocks sit on their faction above.</p>}
              {otherClocks.map((c) => (
                <div role="listitem" key={c.id}>
                  <ClockCard ctx={ctx} clock={c} owner={byId.get(c.fields.owner ?? "")} />
                </div>
              ))}
            </div>
          </div>
        </section>

        <section aria-labelledby="agendas-h" className="flex flex-col gap-3 rounded-lg border border-border bg-surface p-4">
          <div>
            <h2 id="agendas-h" className="text-lg font-semibold text-dm-only">
              NPCs on the move
            </h2>
            <p className="text-sm text-muted">NPCs marked “Acts in world turns” try their next move each turn. Edit an NPC to set moves.</p>
          </div>
          {agendas.length === 0 && <Empty>No NPCs act on their own yet. Edit an NPC and set “Acts in world turns” to yes.</Empty>}
          <ul aria-label="NPC agendas" className="flex flex-col">
            {agendas.map((n) => {
              const where = byId.get(n.fields.whereabouts ?? "");
              const moves = (n.fields.next_moves ?? "")
                .split("\n")
                .map((l) => l.trim())
                .filter(Boolean);
              return (
                <li key={n.id} className="flex items-start gap-3 border-t border-border py-2.5 first:border-t-0 first:pt-0">
                  <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <Link href={lore(ctx, n.id)} className="text-sm font-semibold hover:underline">
                      {n.name}
                    </Link>
                    {n.fields.want && <span className="text-xs text-muted">Wants: {n.fields.want}</span>}
                    <span className="text-xs">
                      <span className="text-muted">Next: </span>
                      {moves[0] ? moves[0].replace(/@\[([^\]\n]{1,200})\]\([0-9a-f-]{36}\)/g, "$1") : <span className="text-warn">no moves left</span>}
                      {moves.length > 1 && <span className="text-muted"> (+{moves.length - 1} more)</span>}
                    </span>
                    <span className="text-xs text-muted">Now at {where ? where.name : "unknown"}</span>
                  </div>
                  {n.fields.mood && <Badge tone={n.fields.mood === "afraid" ? "muted" : n.fields.mood === "calm" ? "good" : "warn"}>{n.fields.mood}</Badge>}
                </li>
              );
            })}
          </ul>
        </section>
      </div>

      <Section id="fronts" title="Threats" hint="Dangers that grow if nobody stops them. Mark each warning sign when it happens." dm>
        <AddForm ctx={ctx} type="front" placeholder="A threat, e.g. The Drowned King">
          <GroupedSelect id="front-danger" name="f_danger" label="Kind of threat" groups={frontKindGroups(ownKinds(fronts.map((f) => f.fields.danger)))} empty="Kind of threat…" other className="max-w-[45%] shrink-0" />
        </AddForm>
        {fronts.length === 0 && <Empty>No threats yet.</Empty>}
        <div className="grid gap-3 md:grid-cols-2">
          {fronts.map((f) => {
            const clock = byId.get(f.fields.clock ?? "");
            return (
              <Card key={f.id} tone="dm" label={f.name}>
                <CardHeader
                  tone="dm"
                  title={<Link href={lore(ctx, f.id)} className="hover:underline">{f.name}</Link>}
                  type={f.fields.danger && <Badge tone="dm">{f.fields.danger}</Badge>}
                  right={<Status row={f} />}
                />
                <CardBody>
                  {f.fields.impulse && <CardPart label="Impulse"><p>{f.fields.impulse}</p></CardPart>}
                  <CardPart label="Warning signs">
                    {f.portents.length > 0 ? (
                      <ol className="flex flex-col gap-1">
                        {f.portents.map((p, i) => (
                          <li key={i} className={`flex gap-2 ${i < f.done ? "text-muted line-through" : i === f.done ? "font-medium" : ""}`}>
                            <span className="w-5 shrink-0 text-right font-mono text-xs">{i < f.done ? "✓" : i + 1}</span>
                            {p}
                          </li>
                        ))}
                      </ol>
                    ) : (
                      <p className="text-muted">Edit the threat to list its warning signs, one per line.</p>
                    )}
                  </CardPart>
                  {f.fields.doom && <CardPart label="If nobody stops it"><p>{f.fields.doom}</p></CardPart>}
                </CardBody>
                {(f.next || f.done > 0 || clock) && (
                  <CardFooter meta={clock && `Clock: ${clock.name}`}>
                    {f.next && <PortentButton id={f.id} by={1} label={`Warning sign happened: ${f.next}`} text="Next sign happened" />}
                    {f.done > 0 && <PortentButton id={f.id} by={-1} label={`Undo last warning sign of ${f.name}`} text="Undo" />}
                  </CardFooter>
                )}
              </Card>
            );
          })}
        </div>
      </Section>

      <Section id="renown" title="Renown" hint="How factions and regions see the party. Consequences that move it show up as suggestions.">
        <RenownBoard
          worldId={ctx.worldId}
          campaignId={ctx.campaignId}
          tracks={of("renown")}
          targets={[...factions, ...of("location")].map((t) => ({ id: t.id, name: t.name, type: t.type, attitude: t.fields.attitude }))}
          consequences={of("consequence")}
          preview={preview}
        />
      </Section>

      <Section id="situations" title="Situations" hint="Who wants what, and what happens if the party does nothing.">
        <AddForm ctx={ctx} type="situation" placeholder="A conflict, e.g. The mill feud" />
        {situations.length === 0 && <Empty>No situations yet.</Empty>}
        <div className="grid gap-3 md:grid-cols-2">
          {situations.map((s) => {
            const actors = (s.fields.actors ?? "").split("\n").filter(Boolean);
            const moves = (s.fields.moves ?? "").split("\n").filter(Boolean);
            const clock = byId.get(s.fields.clock ?? "");
            return (
              <Card key={s.id} label={s.name}>
                <CardHeader title={<Link href={lore(ctx, s.id)} className="hover:underline">{s.name}</Link>} type={<Badge>situation</Badge>} right={<Status row={s} />} />
                <CardBody>
                  {actors.length > 0 && (
                    <CardPart label="Who wants what">
                      <ul className="flex flex-col gap-0.5">
                        {actors.map((a, i) => <li key={i}>{a}</li>)}
                      </ul>
                    </CardPart>
                  )}
                  {moves[0] && <CardPart label="Next move"><p>{moves[0]}</p></CardPart>}
                  {s.fields.nothing && <CardPart label="If nobody acts"><p className="text-dm-only">{s.fields.nothing}</p></CardPart>}
                  {clock && <CardPart label="Clock"><ClockCard ctx={ctx} clock={clock} /></CardPart>}
                  {!actors.length && !moves.length && <p className="text-xs text-muted">Edit to add actors (one per line: name: goal / method / resources) and next moves.</p>}
                </CardBody>
              </Card>
            );
          })}
        </div>
      </Section>

      <Section
        id="rumors"
        title="Rumors"
        hint="Built from written rumors, recent world events and unrevealed secrets about the place."
        actions={
          <Link href={`/w/${ctx.worldId}/c/${ctx.campaignId}/world/news`} className="min-h-9 content-center rounded border border-border px-3 text-sm hover:bg-surface-2">
            News sheet for players
          </Link>
        }
      >
        <RumorRoller worldId={ctx.worldId} campaignId={ctx.campaignId} rows={rows} places={places} preview={preview} />
        <AddForm ctx={ctx} type="rumor" placeholder="Write a rumor, e.g. The harbormaster drinks with smugglers" small />
      </Section>

        </>
      )}
      {!view && (
        <>
      <Section id="log" title="World turn log">
        {turns.length === 0 && <Empty>No world turns yet.</Empty>}
        {turns.map((t) => (
          <div key={t} className="flex flex-col gap-1">
            <h3 className="text-sm font-semibold">
              {t ? `Turn ${t}` : "Other events"}
              {events.find((e) => Number(e.fields.turn) === t && e.fields.when)?.fields.when && (
                <span className="font-normal text-muted"> · {events.find((e) => Number(e.fields.turn) === t && e.fields.when)!.fields.when}</span>
              )}
            </h3>
            <ul className="flex flex-col gap-1 border-l-2 border-border pl-3 text-sm">
              {events
                .filter((e) => (Number(e.fields.turn) || 0) === t)
                .map((e) => (
                  <li key={e.id} className="flex items-center justify-between gap-2">
                    <Link href={lore(ctx, e.id)} className="hover:underline">{e.name}</Link>
                    <Badge tone={e.status === "secret" ? "dm" : e.status === "rumored" ? "accent" : "muted"}>{e.status}</Badge>
                  </li>
                ))}
            </ul>
          </div>
        ))}
      </Section>
        </>
      )}
    </div>
  );
}

/** What the world looks like right now, read while you approve a world turn. Read-only; editing is on the trackers page. */
function WorldNow({ ctx, clocks, fronts, agendas, situations, owner }: { ctx: Ctx; clocks: StoryRow[]; fronts: FrontView[]; agendas: StoryRow[]; situations: StoryRow[]; owner: (id?: string) => string | undefined }) {
  const live = clocks.map(clockView).filter((c) => !c.full).sort((a, b) => b.filled / (b.segments || 1) - a.filled / (a.segments || 1));
  const portents = fronts.filter((f) => f.next);
  const brewing = situations.filter((s) => s.status !== "resolved");
  const empty = live.length + portents.length + agendas.length + brewing.length === 0;
  const block = "flex flex-col gap-2 border-t border-border pt-3 first:border-t-0 first:pt-0";
  return (
    <aside aria-label="The world right now" className="shadow-card flex flex-col gap-3 rounded-xl border border-border bg-surface p-4 lg:sticky lg:top-20">
      <div className="flex items-center justify-between gap-2">
        <h2 className="eyebrow">The world right now</h2>
        <Link href={`/w/${ctx.worldId}/c/${ctx.campaignId}/world/trackers`} className="text-sm font-semibold text-accent hover:underline">
          Edit trackers →
        </Link>
      </div>
      {empty && <p className="text-sm text-muted">Nothing is moving yet. Add a clock, threat or faction in the trackers.</p>}
      <div className="flex flex-col gap-3">
        {live.length > 0 && (
          <ul className={block} aria-label="Clocks">
            {live.slice(0, 5).map((c) => (
              <li key={c.id} className="flex items-center gap-3">
                <ClockPie segments={c.segments} filled={c.filled} size={36} label={c.name} />
                <span className="flex min-w-0 flex-col">
                  <span className="truncate text-sm font-semibold">{c.name}</span>
                  <span className="text-xs text-muted">
                    {c.filled}/{c.segments}
                    {owner(c.fields.owner) && ` · ${owner(c.fields.owner)}`}
                  </span>
                </span>
              </li>
            ))}
            {live.length > 5 && <li className="text-xs text-muted">+{live.length - 5} more clocks</li>}
          </ul>
        )}
        {portents.length > 0 && (
          <div className={block}>
            <h3 className="text-sm font-semibold">Next warning sign</h3>
            {portents.slice(0, 3).map((f) => (
              <p key={f.id} className="flex flex-col">
                <span className="story text-[15px] leading-snug">{f.next}</span>
                <span className="text-xs text-muted">
                  {f.name} · {f.done + 1} of {f.portents.length}
                </span>
              </p>
            ))}
          </div>
        )}
        {agendas.length > 0 && (
          <div className={block}>
            <h3 className="text-sm font-semibold">NPCs on the move</h3>
            <ul className="flex flex-col gap-1.5 text-sm">
              {agendas.slice(0, 6).map((n) => (
                <li key={n.id} className="flex items-center justify-between gap-2">
                  <Link href={lore(ctx, n.id)} className="truncate hover:underline">
                    {n.name}
                  </Link>
                  {n.fields.mood && <Badge tone={n.fields.mood === "afraid" ? "muted" : n.fields.mood === "calm" ? "good" : "warn"}>{n.fields.mood}</Badge>}
                </li>
              ))}
            </ul>
          </div>
        )}
        {brewing.length > 0 && (
          <div className={block}>
            <h3 className="text-sm font-semibold">Situations</h3>
            <ul className="flex flex-col gap-1.5 text-sm">
              {brewing.slice(0, 5).map((s) => (
                <li key={s.id} className="flex items-center justify-between gap-2">
                  <Link href={lore(ctx, s.id)} className="truncate hover:underline">
                    {s.name}
                  </Link>
                  <Badge tone={s.status === "active" ? "warn" : "muted"}>{s.status}</Badge>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </aside>
  );
}

function PortentButton({ id, by, label, text }: { id: string; by: number; label: string; text: string }) {
  return (
    <form action={stepPortent}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="by" value={by} />
      <button aria-label={label} className="min-h-9 rounded border border-dm-only-line bg-surface px-2 text-xs hover:bg-surface-2">
        {text}
      </button>
    </form>
  );
}
