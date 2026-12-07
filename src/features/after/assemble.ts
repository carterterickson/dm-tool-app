// Builds the After flow's props from what the debrief already loads. Pure, shared by the
// real page and the /dev preview.
import { approvedAppearances, type DebriefEntity, type DebriefEvent, type Debrief, type Proposal } from "@/features/memory/debrief";
import { draftRecap } from "@/features/memory/recap";
import { missing, readPrep, threadStatus, type StoryRow } from "@/features/sessions/prep";
import { openThreads, readAfter, readBlocks, readTaps, tapLines, unusedBlocks } from "./after";

export function assembleAfter(input: {
  session: { number: number; prep: unknown; recap: string; location_id: string | null; in_world_date: string };
  events: DebriefEvent[];
  index: (DebriefEntity & { summary?: string })[];
  story: StoryRow[];
  proposals: Proposal[];
  improvised: DebriefEntity[];
  debrief: Debrief;
  pcs: { id: string; name: string }[];
  published?: string[];
}) {
  const { session, debrief: d } = input;
  const byId = new Map(input.index.map((e) => [e.id, e]));
  const names = new Map(input.index.map((e) => [e.id, e.name]));
  const taps = readTaps(session.prep);
  const blocks = readBlocks(session.prep);
  const after = readAfter(d.after);
  const away = missing(readPrep(session.prep).attendance, input.pcs);

  // The rule-based M2 draft, from what the log shows, as the no-AI starting point.
  const approved = approvedAppearances(input.proposals, d).map((r) => ({ ...r, ent: byId.get(r.entity_id) })).filter((r) => r.ent);
  const ref = (id: string | null) => (id && byId.get(id) ? { id, name: byId.get(id)!.name } : null);
  const logDraft = draftRecap({
    startLocation: ref(session.location_id),
    endLocation: ref(d.end_location_id ?? session.location_id),
    endDate: d.end_date || session.in_world_date,
    events: input.events,
    met: approved.filter((r) => r.role === "met" && r.ent!.type === "npc").map((r) => ({ id: r.entity_id, name: r.ent!.name })),
    fought: approved.filter((r) => r.role === "fought").map((r) => ({ id: r.entity_id, name: r.ent!.name })),
    revealed: approved.filter((r) => r.role === "revealed").map((r) => ({ id: r.entity_id, name: r.ent!.name })),
    hotThreads: threadStatus(input.story, session.number).filter((t) => t.status === "hot"),
    worldChanges: d.world_changes,
  });

  return {
    initial: after,
    absent: away.absent.map((p) => p.id),
    base: { proposals: input.proposals, improvised: input.improvised, story: input.story, blocks, taps, extra: [], published: input.published ?? [] },
    tapLines: tapLines(taps, names),
    logDraft,
    recap: session.recap,
    unused: unusedBlocks(blocks, taps)
      .filter((id) => byId.has(id))
      .map((id) => ({ id, name: byId.get(id)!.name, sub: blocks.spares.includes(id) ? "Spare" : "Planned, not reached" })),
    threads: openThreads(input.story).map((t) => ({ id: t.id, name: t.name, status: t.status === "hot" ? "Hot" : t.status === "cooling" ? "Cooling" : "Open" })),
  };
}
