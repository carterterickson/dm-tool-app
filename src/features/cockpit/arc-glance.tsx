import type { StoryRow } from "@/features/sessions/prep";
import { ARC_STAGES, ARC_TYPES, pcArcs, plainMentions, stageIndex } from "@/features/story/arcs";

/**
 * Every PC's arcs at a glance while running a session (Carter, Dec 11: keep the packed A2 cards for
 * the table; the Character arcs page shows one PC at a time). One card per PC, one row per arc.
 */
export function ArcGlance({ pcs, rows, worldId, campaignId, className = "columns-1 gap-2 sm:columns-2 lg:columns-3 xl:columns-4" }: { pcs: StoryRow[]; rows: StoryRow[]; worldId: string; campaignId: string; className?: string }) {
  return (
    <section aria-label="Character arcs at a glance" className={className}>
      {pcs.map((pc) => {
        const arcs = pcArcs(pc, rows).filter((a) => a.status !== "done");
        return (
          <article key={pc.id} aria-label={`${pc.name} arcs`} className="mb-2 flex break-inside-avoid flex-col gap-1.5 rounded-lg border border-border bg-bg p-3 text-sm">
            <div className="flex items-baseline gap-2">
              <a href={`/w/${worldId}/c/${campaignId}/story/characters?pc=${pc.id}`} target="_blank" rel="noreferrer" className="font-semibold text-pc hover:underline">
                {pc.name}
              </a>
              {pc.fields.player && <span className="text-xs text-muted">{pc.fields.player}</span>}
            </div>
            {arcs.length === 0 && <p className="text-xs text-muted">No arc yet.</p>}
            {arcs.map((a) => {
              const at = a.stage ? stageIndex(a.stage) : -1;
              return (
                <div key={a.id} className="flex flex-col gap-1 border-t border-border pt-1.5">
                  <p className="leading-snug">
                    {a.type && <span className="mr-1.5 rounded border border-dm-only-line px-1 text-[11px] font-medium text-dm-only">{ARC_TYPES[a.type].label}</span>}
                    {a.question || <span className="text-muted">No question yet</span>}
                  </p>
                  <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted">
                    <span aria-label={a.stage ? `Stage: ${a.stage}` : "Stage not set"} className="flex gap-0.5">
                      {ARC_STAGES.map((s, i) => (
                        <span key={s} className={`h-1.5 w-3 rounded-full ${i < at ? "bg-good" : i === at ? "bg-accent" : "bg-surface-2 ring-1 ring-border ring-inset"}`} />
                      ))}
                    </span>
                    {a.stage && <span>{a.stage}</span>}
                    {a.hook && <span>· Next: {plainMentions(a.hook)}</span>}
                  </span>
                </div>
              );
            })}
          </article>
        );
      })}
    </section>
  );
}
