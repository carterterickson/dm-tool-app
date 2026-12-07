// Post-session debrief logic (F-06.01, F-06.02). Pure, so it is unit-tested.
import { extractMentions, plainText } from "@/lib/markdown";
import type { AppearanceRole } from "@/lib/supabase/types";

export const ROLES: AppearanceRole[] = ["met", "fought", "revealed", "found", "advanced", "visited", "mentioned"];
export const ROLE_LABEL: Record<AppearanceRole, string> = {
  met: "Met",
  fought: "Fought",
  revealed: "Revealed",
  found: "Found",
  advanced: "Advanced",
  visited: "Visited",
  mentioned: "Mentioned",
};

/** Lower is stronger. One proposal per entity keeps the strongest role. */
const STRENGTH: Record<AppearanceRole, number> = { revealed: 0, fought: 1, found: 2, advanced: 3, met: 4, visited: 5, mentioned: 6 };

export type DebriefEvent = { id: string; kind: string; text: string; entity_id: string | null; created_at: string };
export type DebriefEntity = { id: string; name: string; type: string; tags?: string[] };
export type CombatantRef = { name: string; side: string; entityId?: string };

export type Proposal = {
  entityId: string;
  name: string;
  type: string;
  role: AppearanceRole;
  note: string;
  sources: string[];
};

export type Decision = { status: "approved" | "rejected"; role?: AppearanceRole; note?: string };

export type Debrief = {
  decisions: Record<string, Decision>;
  improvised: Record<string, "keep" | "discard">;
  world_changes: string;
  spotlight: Record<string, boolean>;
  seeds: string[];
  end_location_id: string | null;
  end_date: string;
  /** The After-the-session flow's own answers (src/features/after), kept as stored. */
  after?: Record<string, unknown>;
};

export function readDebrief(raw: unknown): Debrief {
  const r = (raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {}) as Partial<Debrief>;
  const obj = <T,>(v: unknown) => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, T>) : {});
  const decisions: Record<string, Decision> = {};
  for (const [k, d] of Object.entries(obj<Decision>(r.decisions))) {
    if (!d || (d.status !== "approved" && d.status !== "rejected")) continue;
    decisions[k] = {
      status: d.status,
      role: d.role && ROLES.includes(d.role) ? d.role : undefined,
      note: typeof d.note === "string" ? d.note.slice(0, 300) : undefined,
    };
  }
  const improvised: Record<string, "keep" | "discard"> = {};
  for (const [k, v] of Object.entries(obj<string>(r.improvised))) if (v === "keep" || v === "discard") improvised[k] = v;
  const spotlight: Record<string, boolean> = {};
  for (const [k, v] of Object.entries(obj<unknown>(r.spotlight))) spotlight[k] = Boolean(v);
  return {
    decisions,
    improvised,
    spotlight,
    world_changes: typeof r.world_changes === "string" ? r.world_changes.slice(0, 8000) : "",
    seeds: Array.isArray(r.seeds) ? r.seeds.filter((s): s is string => typeof s === "string" && s.trim() !== "").map((s) => s.slice(0, 500)).slice(0, 30) : [],
    end_location_id: typeof r.end_location_id === "string" ? r.end_location_id : null,
    end_date: typeof r.end_date === "string" ? r.end_date.slice(0, 120) : "",
    ...(r.after && typeof r.after === "object" && !Array.isArray(r.after) ? { after: r.after } : {}),
  };
}

const ROLE_BY_KIND: Record<string, AppearanceRole> = { reveal: "revealed", clue: "found", thread: "advanced", combat: "fought" };

function roleFor(type: string, kind: string): AppearanceRole {
  if (ROLE_BY_KIND[kind]) return ROLE_BY_KIND[kind];
  if (kind === "improvised") return type === "location" ? "visited" : "met";
  return "mentioned";
}

/**
 * Everything the table log says happened, as appearance proposals (T-06.01.01).
 * Sources: the event's own entity, @-mentions in event text, combatants linked to
 * entities (PCs left out) and the session's party location.
 */
export function buildProposals(input: {
  events: DebriefEvent[];
  combatants: CombatantRef[];
  index: DebriefEntity[];
  locationId: string | null;
}): Proposal[] {
  const byId = new Map(input.index.map((e) => [e.id, e]));
  const out = new Map<string, Proposal>();
  const add = (id: string, role: AppearanceRole, note: string, source: string) => {
    const e = byId.get(id);
    if (!e || ["pc", "inbox", "consequence"].includes(e.type)) return;
    const clean = plainText(note).replace(/\s+/g, " ").trim().slice(0, 300);
    const cur = out.get(id);
    if (!cur) {
      out.set(id, { entityId: id, name: e.name, type: e.type, role, note: clean, sources: [source] });
      return;
    }
    if (STRENGTH[role] < STRENGTH[cur.role]) {
      cur.role = role;
      if (clean) cur.note = clean;
    } else if (!cur.note && clean) cur.note = clean;
    if (!cur.sources.includes(source)) cur.sources.push(source);
  };

  for (const ev of input.events) {
    if (ev.entity_id) {
      const e = byId.get(ev.entity_id);
      if (e) add(e.id, roleFor(e.type, ev.kind), ev.kind === "reveal" || ev.kind === "clue" || ev.kind === "thread" ? "" : ev.text, ev.kind);
    }
    for (const m of extractMentions(ev.text)) {
      const e = byId.get(m.id);
      if (!e) continue;
      // A mention inside an "improvised" log line is the improvised entity itself.
      const role = ev.kind === "improvised" ? roleFor(e.type, "improvised") : e.type === "npc" && ev.kind === "moment" ? "met" : "mentioned";
      add(e.id, role, m.context, ev.kind);
    }
  }
  for (const c of input.combatants) if (c.entityId && c.side !== "pc") add(c.entityId, "fought", "", "combat");
  if (input.locationId) add(input.locationId, "visited", "", "location");

  return [...out.values()].sort((a, b) => STRENGTH[a.role] - STRENGTH[b.role] || a.name.localeCompare(b.name));
}

/** Entities improvised in this session (tagged by the Off-script lifeline). */
export function improvisedIn(index: DebriefEntity[], sessionNumber: number) {
  const tag = `improvised-s${sessionNumber}`;
  return index.filter((e) => e.tags?.includes(tag));
}

/** Apply saved decisions: what will be written to `appearances` on finish. */
export function approvedAppearances(proposals: Proposal[], d: Debrief) {
  return proposals.flatMap((p) => {
    const dec = d.decisions[p.entityId];
    if (dec?.status === "rejected") return [];
    return [{ entity_id: p.entityId, role: dec?.role ?? p.role, note: (dec?.note ?? p.note).slice(0, 300) }];
  });
}

/** Add "next time" seeds as a prep section on the next session, without duplicates (T-06.01.07). */
export function mergeSeeds<P extends { sections: { key: string; title: string; hint: string; items: { id: string; text: string; done: boolean }[] }[] }>(
  prep: P,
  seeds: string[],
  fromSession: number,
): P {
  if (!seeds.length) return prep;
  const sections = prep.sections.map((s) => ({ ...s, items: [...s.items] }));
  let sec = sections.find((s) => s.key === "seeds");
  if (!sec) {
    sec = { key: "seeds", title: "From last session", hint: "Ideas you noted in the debrief", items: [] };
    sections.unshift(sec);
  }
  const have = new Set(sec.items.map((i) => i.text.trim()));
  seeds.forEach((text, n) => {
    if (have.has(text.trim())) return;
    sec!.items.push({ id: `seed-${fromSession}-${n}`, text: text.trim(), done: false });
  });
  return { ...prep, sections };
}
