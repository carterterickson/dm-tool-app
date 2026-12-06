// M3 "Living story" logic: arcs and beats, three-clue checker, foreshadowing, spotlight,
// clocks, fronts, faction actions, world turn and rumors. Pure, so it is unit-tested.
import type { StoryRow } from "@/features/sessions/prep";

const num = (v: string | undefined, fallback = 0) => {
  const n = Number(v);
  return v !== undefined && v !== "" && Number.isFinite(n) ? n : fallback;
};
const lines = (v: string | undefined) =>
  (v ?? "")
    .split("\n")
    .map((l) => l.replace(/^\s*[-*\d.)]+\s+/, "").trim())
    .filter(Boolean);
const byType = (rows: StoryRow[], type: string) => rows.filter((r) => r.type === type);

/** The goal a faction works on next: its first short-term goal, else the mid, else the long-term one. */
export function nextGoal(f: StoryRow): string {
  return (f.fields.goal_short_1 || f.fields.goal_short_2 || f.fields.goal_mid || f.fields.goal || "").trim();
}

// Arcs and beats (F-03.01) ---------------------------------------------------------------

export type BeatView = StoryRow & { order: number; branchOf: string | null; here: boolean };
export type ArcLane = StoryRow & { beats: BeatView[]; current: string | null; progress: { done: number; total: number } };

/** Arcs as lanes with ordered beats; beats with no arc go in an "Unsorted" lane. */
export function storylineLanes(rows: StoryRow[]): ArcLane[] {
  const beats = byType(rows, "beat");
  const arcs = byType(rows, "arc").sort((a, b) => num(a.fields.order, 99) - num(b.fields.order, 99) || a.name.localeCompare(b.name));
  const lane = (arc: StoryRow, mine: StoryRow[]): ArcLane => {
    const current = arc.fields.current_beat || null;
    const views = mine
      .map((b) => ({ ...b, order: num(b.fields.order, 999), branchOf: b.fields.after || null, here: b.id === current }))
      .sort((a, b) => a.order - b.order || a.name.localeCompare(b.name));
    const counted = views.filter((b) => b.status !== "skipped");
    return { ...arc, beats: views, current, progress: { done: counted.filter((b) => b.status === "done").length, total: counted.length } };
  };
  const ids = new Set(arcs.map((a) => a.id));
  const lanes = arcs.map((a) => lane(a, beats.filter((b) => b.fields.arc === a.id)));
  const loose = beats.filter((b) => !b.fields.arc || !ids.has(b.fields.arc));
  if (loose.length) lanes.push(lane({ id: "", name: "Unsorted beats", type: "arc", status: "", summary: "", fields: {} }, loose));
  return lanes;
}

/** Moving the party marker: the old beat is done, the new one is in play. */
export function moveMarker(lane: ArcLane, beatId: string): { beat: string; status: string }[] {
  const out: { beat: string; status: string }[] = [];
  if (lane.current && lane.current !== beatId) {
    const old = lane.beats.find((b) => b.id === lane.current);
    if (old && old.status === "in play") out.push({ beat: old.id, status: "done" });
  }
  out.push({ beat: beatId, status: "in play" });
  return out;
}

// Character arcs and hooks (F-03.02) ------------------------------------------------------

export type Hook = { text: string; status: "unused" | "planted" | "in play" | "paid off" };

/** Backstory hooks are lines; an optional [planted] / [in play] / [paid off] prefix sets the status. */
export function parseHooks(v: string | undefined): Hook[] {
  return (v ?? "")
    .split("\n")
    .map((l) => l.trim().replace(/^[-*]\s+/, ""))
    .filter(Boolean)
    .map((l) => {
      const m = l.match(/^\[(unused|planted|in play|paid off)\]\s*/i);
      return { text: m ? l.slice(m[0].length) : l, status: (m ? m[1].toLowerCase() : "unused") as Hook["status"] };
    });
}

export function formatHooks(hooks: Hook[]) {
  return hooks.map((h) => (h.status === "unused" ? h.text : `[${h.status}] ${h.text}`)).join("\n");
}

/** Next hook to use for a PC: one already in play, else the first unused one. */
export function nextHook(pc: StoryRow): Hook | null {
  const hooks = parseHooks(pc.fields.hooks);
  return hooks.find((h) => h.status === "in play") ?? hooks.find((h) => h.status === "planted") ?? hooks.find((h) => h.status === "unused") ?? null;
}

// Spotlight (F-03.08, from cockpit moments until the M2 debrief adds checkboxes) -----------

export type SpotlightEvent = { entity_id: string | null; session: number; kind: string };
export type SpotlightRow = { pc: StoryRow; perSession: number[]; total: number; needsMoment: boolean };

/**
 * Spotlight per PC over the last `n` sessions. A PC "needs a moment" when they were under the
 * table average in each of the last two sessions.
 */
export function spotlight(pcs: StoryRow[], events: SpotlightEvent[], sessions: number[], n = 4): SpotlightRow[] {
  const recent = [...new Set(sessions)].sort((a, b) => a - b).slice(-n);
  const active = pcs.filter((p) => p.type === "pc" && !["retired", "dead"].includes(p.status));
  const count = (pc: string, s: number) => events.filter((e) => e.entity_id === pc && e.session === s).length;
  const avg = (s: number) => (active.length ? active.reduce((t, p) => t + count(p.id, s), 0) / active.length : 0);
  const lastTwo = recent.slice(-2);
  return active.map((pc) => {
    const perSession = recent.map((s) => count(pc.id, s));
    return {
      pc,
      perSession,
      total: perSession.reduce((a, b) => a + b, 0),
      needsMoment: lastTwo.length === 2 && lastTwo.every((s) => count(pc.id, s) < avg(s)),
    };
  });
}

// Three-clue checker (F-03.05) -------------------------------------------------------------

export type ConclusionView = StoryRow & { found: number; open: number; reachable: number; warn: boolean };

/** Reachable = found + not yet found (lost clues don't count). Warn below `min` until reached. */
export function conclusionCheck(rows: StoryRow[], min = 3): ConclusionView[] {
  const clues = byType(rows, "clue");
  return byType(rows, "conclusion").map((c) => {
    const mine = clues.filter((k) => k.fields.conclusion === c.id);
    const found = mine.filter((k) => k.status === "found").length;
    const open = mine.filter((k) => k.status !== "found" && k.status !== "lost").length;
    return { ...c, found, open, reachable: found + open, warn: c.status !== "reached" && found + open < min };
  });
}

// Foreshadowing (F-03.07) ------------------------------------------------------------------

export type ForeshadowView = StoryRow & { lastSeen: number | null; age: number | null; mentions: number; stale: boolean };

export function foreshadowLedger(rows: StoryRow[], current: number, staleAfter = 4): ForeshadowView[] {
  return byType(rows, "foreshadow")
    .map((f) => {
      const planted = f.fields.planted_in ? num(f.fields.planted_in, NaN) : NaN;
      const again = (f.fields.reinforced_in ?? "").split(/[,\s]+/).map(Number).filter((n) => Number.isFinite(n) && n > 0);
      const seen = [planted, ...again].filter((n) => Number.isFinite(n));
      const lastSeen = seen.length ? Math.max(...seen) : null;
      const live = f.status === "planted" || f.status === "reinforced";
      return {
        ...f,
        lastSeen,
        age: Number.isFinite(planted) ? Math.max(0, current - planted) : null,
        mentions: seen.length,
        stale: live && lastSeen !== null && current - lastSeen >= staleAfter,
      };
    })
    .sort((a, b) => (b.age ?? -1) - (a.age ?? -1) || a.name.localeCompare(b.name));
}

/** Reinforce action (T-03.07.03): add the session to the list once. */
export function reinforce(list: string | undefined, session: number) {
  const s = new Set((list ?? "").split(/[,\s]+/).filter(Boolean));
  s.add(String(session));
  return [...s].map(Number).filter(Number.isFinite).sort((a, b) => a - b).join(", ");
}

// Clocks (F-07.02) -------------------------------------------------------------------------

export type ClockView = StoryRow & { segments: number; filled: number; full: boolean };

export function clockView(c: StoryRow): ClockView {
  const segments = Math.min(24, Math.max(2, num(c.fields.segments, 6)));
  const filled = Math.min(segments, Math.max(0, num(c.fields.filled, 0)));
  return { ...c, segments, filled, full: filled >= segments };
}

export type TickResult = {
  id: string;
  filled: number;
  status: string;
  /** Set when this tick filled the clock. */
  fired: { trigger: string; start: string | null } | null;
};

/** Tick (or untick with a negative amount). Filling it fires the trigger and starts the linked clock. */
export function tickClock(c: StoryRow, by = 1): TickResult {
  const v = clockView(c);
  const filled = Math.min(v.segments, Math.max(0, v.filled + by));
  const nowFull = filled >= v.segments;
  return {
    id: c.id,
    filled,
    status: nowFull ? "full" : c.status === "full" ? "running" : c.status || "running",
    fired: nowFull && !v.full ? { trigger: c.fields.trigger || `${c.name} is full`, start: c.fields.then || null } : null,
  };
}

/** SVG pie slices for a clock: one path per segment. */
export function clockSlices(segments: number, r = 20) {
  return Array.from({ length: segments }, (_, i) => {
    const a0 = (i / segments) * 2 * Math.PI - Math.PI / 2;
    const a1 = ((i + 1) / segments) * 2 * Math.PI - Math.PI / 2;
    const p = (a: number) => `${(r + r * Math.cos(a)).toFixed(2)} ${(r + r * Math.sin(a)).toFixed(2)}`;
    return `M ${r} ${r} L ${p(a0)} A ${r} ${r} 0 0 1 ${p(a1)} Z`;
  });
}

// Fronts (F-07.01) -------------------------------------------------------------------------

export type FrontView = StoryRow & { portents: string[]; done: number; next: string | null };

export function frontView(f: StoryRow): FrontView {
  const portents = lines(f.fields.portents);
  const done = Math.min(portents.length, Math.max(0, num(f.fields.portents_done, 0)));
  return { ...f, portents, done, next: portents[done] ?? null };
}

// World turn (F-07.03, F-07.04) ------------------------------------------------------------

/** Small seeded RNG (mulberry32) so a world turn can be replayed and tested. */
export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const d6 = (r: () => number) => 1 + Math.floor(r() * 6);

export const ELAPSED = [
  { key: "days", label: "A few days", rolls: 1 },
  { key: "weeks", label: "A week or two", rolls: 1 },
  { key: "month", label: "About a month", rolls: 2 },
  { key: "season", label: "A season or more", rolls: 3 },
] as const;
export type Elapsed = (typeof ELAPSED)[number]["key"];

export type FactionAction = "lie low" | "recruit" | "advance goal" | "attack rival" | "scheme against party";

/** Faction action table (T-07.03.05): d6 picks the action, d6 + stat tier ≥ 6 succeeds. */
export const ACTION_TABLE: { roll: number[]; action: FactionAction; stat: string }[] = [
  { roll: [1], action: "lie low", stat: "cunning" },
  { roll: [2], action: "recruit", stat: "wealth" },
  { roll: [3, 4], action: "advance goal", stat: "reach" },
  { roll: [5], action: "attack rival", stat: "power" },
  { roll: [6], action: "scheme against party", stat: "cunning" },
];

export type Effect =
  | { kind: "tick"; clock: string; by: number }
  | { kind: "portent"; front: string }
  | { kind: "status"; entity: string; status: string }
  | { kind: "field"; entity: string; values: Record<string, string> };

export type Proposal = {
  key: string;
  text: string;
  source: string | null;
  sourceName: string;
  roll: string;
  effects: Effect[];
  /** Suggest turning it into a rumor the players can hear. */
  rumor: boolean;
};

export type WorldInput = {
  factions: StoryRow[];
  fronts: StoryRow[];
  clocks: StoryRow[];
  situations: StoryRow[];
  /** NPCs flagged to act in world turns (F-07.06), and location ids they can move to. */
  npcs?: StoryRow[];
  places?: string[];
};

/**
 * Proposed offscreen events for one world turn (T-07.04.01). Nothing is written here:
 * Carter approves, edits or rejects each one first.
 */
/**
 * A faction's goal clock in one campaign: its `goal_clock` when that clock is in this campaign, else
 * the campaign clock it owns (factions are world-wide, clocks are per campaign).
 */
export function factionGoalClock<T extends { id: string; fields: Record<string, string> }>(faction: { id: string; fields: Record<string, string> }, clocks: T[]): T | undefined {
  return clocks.find((c) => c.id === faction.fields.goal_clock) ?? clocks.find((c) => c.fields.owner === faction.id);
}

export function proposeWorldTurn(input: WorldInput, elapsed: Elapsed, seed: number): Proposal[] {
  const r = rng(seed);
  const rolls = ELAPSED.find((e) => e.key === elapsed)?.rolls ?? 1;
  const clocks = new Map(input.clocks.map((c) => [c.id, c]));
  const out: Proposal[] = [];
  const live = (c: StoryRow | undefined) => c && c.status !== "paused" && !clockView(c).full;

  for (const f of input.factions.filter((f) => !["destroyed"].includes(f.status))) {
    const goal = factionGoalClock(f, input.clocks);
    for (let i = 0; i < rolls; i++) {
      const pick = d6(r);
      let row = ACTION_TABLE.find((a) => a.roll.includes(pick))!;
      const rival = (f.fields.rivals ?? "").match(/@\[([^\]]+)\]/)?.[1] ?? null;
      const hostile = ["hostile", "wary"].includes(f.fields.attitude ?? "");
      if ((row.action === "attack rival" && !rival) || (row.action === "scheme against party" && !hostile)) row = ACTION_TABLE[2];
      const tier = num(f.fields[row.stat], 2);
      const out2 = d6(r);
      const ok = out2 + tier >= 6;
      const effects: Effect[] = [];
      let text: string;
      switch (row.action) {
        case "lie low":
          text = `${f.name} lies low and covers its tracks.`;
          break;
        case "recruit":
          text = ok ? `${f.name} recruits new muscle and coin.` : `${f.name} tries to recruit, but word gets out.`;
          break;
        case "advance goal":
          if (ok && live(goal)) effects.push({ kind: "tick", clock: goal!.id, by: out2 + tier >= 9 ? 2 : 1 });
          text = ok
            ? `${f.name} makes progress${goal ? ` on “${goal.name}”` : ""}${nextGoal(f) ? `${goal ? " toward" : ":"} ${nextGoal(f)}` : ""}.`
            : `${f.name} suffers a setback${goal ? ` on “${goal.name}”` : ""}.`;
          break;
        case "attack rival":
          text = ok ? `${f.name} strikes at ${rival} and wins the exchange.` : `${f.name} moves against ${rival} and is driven off.`;
          break;
        case "scheme against party":
          text = ok ? `${f.name} sets a trap for the party.` : `${f.name} plots against the party, but leaves a trail.`;
          break;
      }
      out.push({
        key: `f-${f.id}-${i}`,
        text,
        source: f.id,
        sourceName: f.name,
        roll: `${row.action}: d6 ${pick}; ${row.stat} ${tier} + d6 ${out2} = ${tier + out2} (${ok ? "success" : "fail"})`,
        effects,
        rumor: row.action !== "lie low",
      });
    }
  }

  for (const f of input.fronts.filter((f) => f.status === "active")) {
    const v = frontView(f);
    const pick = d6(r) + rolls - 1;
    if (!v.next || pick < 4) continue;
    const clock = clocks.get(f.fields.clock ?? "");
    out.push({
      key: `front-${f.id}`,
      text: `Grim portent: ${v.next}`,
      source: f.id,
      sourceName: f.name,
      roll: `d6 ${pick - rolls + 1}${rolls > 1 ? ` + ${rolls - 1} for time` : ""} ≥ 4`,
      effects: [{ kind: "portent", front: f.id }, ...(live(clock) ? [{ kind: "tick" as const, clock: clock!.id, by: 1 }] : [])],
      rumor: true,
    });
  }

  for (const s of input.situations.filter((s) => s.status !== "resolved")) {
    const move = lines(s.fields.moves)[0];
    if (!move) continue;
    const clock = clocks.get(s.fields.clock ?? "");
    out.push({
      key: `sit-${s.id}`,
      text: `${s.name}: ${move}`,
      source: s.id,
      sourceName: s.name,
      roll: "next move (nobody stopped it)",
      effects: live(clock) ? [{ kind: "tick", clock: clock!.id, by: 1 }] : [],
      rumor: true,
    });
  }

  // Running clocks owned by nothing that already acted tick on their own over longer stretches.
  const ticked = new Set(out.flatMap((p) => p.effects.filter((e) => e.kind === "tick").map((e) => (e as { clock: string }).clock)));
  for (const c of input.clocks) {
    if (ticked.has(c.id) || !live(c) || c.status !== "running" || rolls < 2) continue;
    out.push({ key: `clock-${c.id}`, text: `Time passes: “${c.name}” advances.`, source: c.id, sourceName: c.name, roll: "elapsed time", effects: [{ kind: "tick", clock: c.id, by: 1 }], rumor: false });
  }

  out.push(...npcMoves(input.npcs ?? [], new Set(input.places ?? []), r));
  return out;
}

const MOOD_BONUS: Record<string, number> = { eager: 1, desperate: 1, scheming: 1, angry: 0, calm: 0, afraid: -1 };
const plainMentions = (s: string) => s.replace(/@\[([^\]\n]{1,200})\]\([0-9a-f-]{36}\)/g, "$1");
const clip = (s: string, n = 200) => (s.length > n ? s.slice(0, n - 1).trimEnd() + "…" : s);

/**
 * NPC agendas (T-07.06.02): each flagged NPC tries its next move. d6 + mood ≥ 3 succeeds:
 * the move happens, leaves the list, and an @-mentioned place becomes where they are now.
 */
export function npcMoves(npcs: StoryRow[], places: Set<string>, r: () => number): Proposal[] {
  const out: Proposal[] = [];
  for (const n of npcs) {
    if (n.fields.agenda !== "yes" || ["dead", "gone"].includes(n.status)) continue;
    const moves = lines(n.fields.next_moves);
    const move = moves[0];
    if (!move) continue;
    const bonus = MOOD_BONUS[n.fields.mood ?? ""] ?? 0;
    const pick = d6(r);
    const ok = pick + bonus >= 3;
    const roll = `next move: d6 ${pick}${bonus ? ` ${bonus > 0 ? "+" : "−"} ${Math.abs(bonus)} (${n.fields.mood})` : ""} ≥ 3 (${ok ? "success" : "stalled"})`;
    if (!ok) {
      out.push({ key: `npc-${n.id}`, text: clip(`${n.name} is held up: ${plainMentions(move)} will have to wait.`), source: n.id, sourceName: n.name, roll, effects: [], rumor: false });
      continue;
    }
    const to = [...move.matchAll(/@\[[^\]\n]{1,200}\]\(([0-9a-f-]{36})\)/g)].map((m) => m[1]).find((id) => places.has(id));
    out.push({
      key: `npc-${n.id}`,
      text: clip(`${n.name}: ${plainMentions(move)}`),
      source: n.id,
      sourceName: n.name,
      roll,
      effects: [{ kind: "field", entity: n.id, values: { next_moves: moves.slice(1).join("\n"), ...(to ? { whereabouts: to } : {}) } }],
      rumor: true,
    });
  }
  return out;
}

/** Apply approved effects to clocks in memory; returns the new state and any triggers that fired. */
export function applyTicks(clocks: StoryRow[], effects: Effect[]) {
  const state = new Map(clocks.map((c) => [c.id, c]));
  const fired: { clock: string; trigger: string; start: string | null }[] = [];
  for (const e of effects) {
    if (e.kind !== "tick") continue;
    const c = state.get(e.clock);
    if (!c) continue;
    const t = tickClock(c, e.by);
    state.set(c.id, { ...c, status: t.status, fields: { ...c.fields, filled: String(t.filled) } });
    if (t.fired) {
      fired.push({ clock: c.id, ...t.fired });
      const next = t.fired.start ? state.get(t.fired.start) : undefined;
      if (next && next.status === "paused") state.set(next.id, { ...next, status: "running" });
    }
  }
  return { clocks: [...state.values()], fired };
}

// Rumors (F-07.05) -------------------------------------------------------------------------

export type RumorOption = { key: string; text: string; truth: string; rumorId: string | null; from: string };

/**
 * Rumor table for a place (T-07.05.02): written rumors heard there or anywhere, recent
 * world events and unrevealed secrets about the place. Unheard ones first.
 */
export function rumorTable(rows: StoryRow[], locationId: string | null, opts: { latestTurn?: number } = {}): RumorOption[] {
  const out: RumorOption[] = [];
  const here = (r: StoryRow) => !r.fields.where || !locationId || r.fields.where === locationId;
  for (const r of byType(rows, "rumor").filter((r) => r.status !== "heard" && here(r)))
    out.push({ key: r.id, text: r.name, truth: r.fields.truth || "true", rumorId: r.id, from: "rumor" });
  const used = new Set(byType(rows, "rumor").map((r) => r.fields.source).filter(Boolean));
  const turn = opts.latestTurn ?? Math.max(0, ...byType(rows, "event").map((e) => num(e.fields.turn)));
  for (const e of byType(rows, "event").filter((e) => e.status !== "secret" && num(e.fields.turn) >= turn - 1 && here(e) && !used.has(e.id)))
    out.push({ key: `event-${e.id}`, text: e.name, truth: "true", rumorId: null, from: "world event" });
  for (const s of byType(rows, "secret").filter((s) => s.status !== "revealed" && !used.has(s.id) && (!locationId || s.fields.about === locationId)))
    out.push({ key: `secret-${s.id}`, text: s.name, truth: "partly", rumorId: null, from: "secret" });
  return out;
}

export function rollRumor(table: RumorOption[], random: () => number = Math.random): RumorOption | null {
  return table.length ? table[Math.floor(random() * table.length)] : null;
}

// Puzzles (F-03.10) ------------------------------------------------------------------------

export function hintLadder(p: StoryRow) {
  return [p.fields.hint1, p.fields.hint2, p.fields.hint3].filter((h): h is string => !!h);
}

// Clue map (T-03.05.05) --------------------------------------------------------------------

export type MapNode = { id: string; label: string; kind: "place" | "conclusion"; x: number; y: number; h: number; warn?: boolean };
export type MapEdge = { id: string; from: string; to: string; label: string; status: string; port: number };

/**
 * Node map: places where clues sit on the left, conclusions on the right, one arrow per clue.
 * Clues with no place come from a "Floating" node. Each clue leaves its place from its own port
 * (a place box grows with its clue count) so labels never overlap.
 */
export function clueMap(rows: StoryRow[], opts: { width?: number; gap?: number; port?: number } = {}) {
  const width = opts.width ?? 720;
  const gap = opts.gap ?? 20;
  const portH = opts.port ?? 22;
  const names = new Map(rows.map((r) => [r.id, r.name]));
  const checks = conclusionCheck(rows);
  const clues = byType(rows, "clue").filter((c) => c.fields.conclusion && checks.some((k) => k.id === c.fields.conclusion));
  const placeKey = (c: StoryRow) => (c.fields.where ? `p:${c.fields.where.trim().toLowerCase()}` : "p:floating");
  const placeLabel = new Map<string, string>();
  for (const c of clues) placeLabel.set(placeKey(c), c.fields.where ? names.get(c.fields.where) ?? c.fields.where.trim() : "Floating");
  const places = [...placeLabel].sort((a, b) => (a[0] === "p:floating" ? 1 : b[0] === "p:floating" ? -1 : a[1].localeCompare(b[1])));
  const nodes: MapNode[] = [];
  const edges: MapEdge[] = [];
  let y = 16;
  for (const [id, label] of places) {
    const mine = clues.filter((c) => placeKey(c) === id);
    const h = Math.max(36, 32 + mine.length * portH);
    nodes.push({ id, label, kind: "place", x: 16, y, h });
    mine.forEach((c, j) => edges.push({ id: c.id, from: id, to: c.fields.conclusion, label: c.name, status: c.status, port: y + 40 + j * portH }));
    y += h + gap;
  }
  let yc = 16;
  for (const c of checks) {
    nodes.push({ id: c.id, label: c.name, kind: "conclusion", x: width - 16, y: yc, h: 36, warn: c.warn });
    yc += 36 + gap * 2;
  }
  return { nodes, edges, height: Math.max(y, yc, 60) };
}

/** New order values after dragging `moved` to sit before `before` (or to the end). */
export function reorder(ids: string[], moved: string, before: string | null) {
  const rest = ids.filter((id) => id !== moved);
  const at = before ? rest.indexOf(before) : -1;
  rest.splice(at < 0 ? rest.length : at, 0, moved);
  return rest.map((id, i) => ({ id, order: i + 1 }));
}

// News sheet (T-07.05.03) ------------------------------------------------------------------

/** Player-safe items for a news sheet: public world events and true or partly-true rumors. No truth labels. */
export function newsSheet(rows: StoryRow[], opts: { turns?: number } = {}) {
  const events = byType(rows, "event").filter((e) => e.status !== "secret");
  const latest = Math.max(0, ...events.map((e) => num(e.fields.turn)));
  const keep = opts.turns ?? 2;
  const recent = events.filter((e) => num(e.fields.turn) > latest - keep).sort((a, b) => num(b.fields.turn) - num(a.fields.turn));
  const usedEvents = new Set(recent.map((e) => e.id));
  const rumors = byType(rows, "rumor").filter((r) => r.fields.truth !== "false" && !usedEvents.has(r.fields.source ?? ""));
  const when = recent.find((e) => e.fields.when)?.fields.when ?? "";
  return { headline: recent[0]?.name ?? null, stories: recent.slice(1).map((e) => e.name), rumors: rumors.map((r) => r.name), when, turn: latest };
}
