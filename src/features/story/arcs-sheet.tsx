import Link from "next/link";
import type { StoryRow } from "@/features/sessions/prep";
import { setArcField } from "./actions";
import { ARC_STAGES, ARC_TYPES, arcTraySlot, arcView, GLOSSARY, plainMentions } from "./arcs";
import { gist, hasMore } from "@/features/ai/gist";
import { ArcAi } from "./arc-ai";
import { PencilIcon } from "@/features/ai/field-ai";
import { editHref } from "@/lib/back-path";
import { AutoSelect } from "./auto-select";
import { QuestionRoller } from "./question-roller";
import { Badge, Empty, lore, type Ctx } from "./ui";

const cell = "flex flex-col gap-0.5 text-sm";
const label = "text-xs font-semibold text-muted uppercase md:hidden";

/** The Character Arcs sheet: every PC's obstacle, struggle and stage on one page. */
export function ArcsSheet({ ctx, pcs, needsMoment, preview = false }: { ctx: Ctx; pcs: StoryRow[]; needsMoment: Set<string>; preview?: boolean }) {
  if (pcs.length === 0) return <Empty>No PCs yet. Add them in Lore.</Empty>;
  const views = pcs.map(arcView);
  return (
    <div className="flex flex-col gap-3">
      <div role="table" aria-label="Character arcs sheet" className="flex flex-col rounded-lg border border-border bg-surface">
        <div role="row" className="hidden gap-3 border-b border-border px-3 py-2 text-xs font-semibold text-muted uppercase md:grid md:grid-cols-[9rem_8.5rem_1fr_1fr_9rem]">
          <span role="columnheader">PC</span>
          <span role="columnheader">Arc type</span>
          <span role="columnheader">External obstacle</span>
          <span role="columnheader">Internal struggle</span>
          <span role="columnheader">Stage</span>
        </div>
        {views.map((a) => {
          const t = a.type ? ARC_TYPES[a.type] : null;
          const aiFor = (missing: "obstacle" | "struggle") => (
            <ArcAi
              worldId={ctx.worldId}
              campaignId={ctx.campaignId}
              pc={{ id: a.pc.id, name: a.pc.name, summary: a.pc.summary ?? "", fields: a.pc.fields as Record<string, string> }}
              missing={missing}
              preview={preview}
            />
          );
          return (
            <div
              key={a.pc.id}
              role="row"
              aria-label={a.pc.name}
              className="grid gap-3 border-b border-border px-3 py-3 last:border-b-0 sm:grid-cols-2 md:grid-cols-[9rem_8.5rem_1fr_1fr_9rem]"
            >
              <div role="cell" className={`${cell} sm:col-span-2 md:col-span-1`}>
                <Link href={lore(ctx, a.pc.id)} className="font-semibold hover:underline">
                  {a.pc.name}
                </Link>
                {a.pc.fields.player && <span className="text-xs text-muted">{a.pc.fields.player}</span>}
                {/* Always here, whatever is filled in (review #500). */}
                <Link href={editHref(ctx.worldId, a.pc.id, `/w/${ctx.worldId}/c/${ctx.campaignId}/story/characters`, "#ef-arc_question")} aria-label={`Edit ${a.pc.name}'s arc`} className="-ml-1 inline-flex min-h-8 items-center gap-1 self-start rounded-md px-1 text-xs font-medium text-accent hover:bg-surface-2">
                  <PencilIcon /> Edit arc
                </Link>
                {needsMoment.has(a.pc.id) && <Badge tone="warn">needs a moment</Badge>}
              </div>
              <div role="cell" className={cell}>
                <span className={label}>Arc type</span>
                <form action={setArcField}>
                  <input type="hidden" name="id" value={a.pc.id} />
                  <input type="hidden" name="field" value="arc_type" />
                  <AutoSelect name="value" value={a.type ?? ""} options={Object.keys(ARC_TYPES)} placeholder="Pick a type" label={`Arc type for ${a.pc.name}`} />
                </form>
                {t && <span className="text-xs text-muted">{t.about}</span>}
              </div>
              <div role="cell" className={cell}>
                <span className={label}>External obstacle</span>
                {/* The AI button stays in the same spot once a pick is saved, so its options stay open to switch (review #500). */}
                {a.obstacle ? <OneLine text={plainMentions(a.obstacle)} /> : <span className="text-muted">Not set</span>}
                {aiFor("obstacle")}
              </div>
              <div role="cell" className={cell}>
                <span className={label}>Internal struggle</span>
                {a.struggle ? (
                  <OneLine text={plainMentions(a.struggle)} />
                ) : t ? (
                  <details className="text-xs">
                    <summary className="cursor-pointer text-muted">Not set · struggles that fit</summary>
                    <ul className="mt-1 list-disc pl-4">
                      {t.struggles.map((s) => (
                        <li key={s}>{s}</li>
                      ))}
                    </ul>
                  </details>
                ) : (
                  <span className="text-muted">Not set</span>
                )}
                {aiFor("struggle")}
              </div>
              <div role="cell" className={cell}>
                <span className={label}>Stage</span>
                <form action={setArcField}>
                  <input type="hidden" name="id" value={a.pc.id} />
                  <input type="hidden" name="field" value="arc_stage" />
                  <AutoSelect name="value" value={a.stage} options={ARC_STAGES} placeholder="Not started" label={`Arc stage for ${a.pc.name}`} />
                </form>
              </div>
              <div id={arcTraySlot(a.pc.id)} className="flex flex-col gap-2 empty:hidden sm:col-span-2 md:col-span-5" />
              {a.missing && (
                <div className="sm:col-span-2 md:col-span-5">
                  <QuestionRoller
                    name={a.pc.name}
                    player={a.pc.fields.player}
                    missing={a.missing}
                    hint={
                      a.missing === "both"
                        ? "No obstacle or struggle yet. Start from whichever the player has in mind."
                        : a.missing === "obstacle"
                          ? "Has a struggle. Build an obstacle in the world to push on it."
                          : "Has an obstacle. Talk with the player about a struggle that fits it."
                    }
                  />
                </div>
              )}
            </div>
          );
        })}
      </div>
      <details className="rounded-lg border border-border bg-surface px-3 py-2 text-sm">
        <summary className="cursor-pointer font-medium">What the words mean</summary>
        <dl className="mt-2 grid gap-x-3 gap-y-1 sm:grid-cols-[6rem_1fr]">
          {GLOSSARY.map((g) => (
            <div key={g.term} className="contents">
              <dt className="font-semibold">{g.term}</dt>
              <dd className="text-muted">{g.means}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-2 text-xs text-muted">Revisit arcs with your players every 3 or 4 sessions. Ideas from the GM&rsquo;s Handbook of Proactive Roleplaying.</p>
      </details>
    </div>
  );
}

/** A long obstacle or struggle as one line; the whole text opens underneath (note on #344). */
function OneLine({ text }: { text: string }) {
  if (!hasMore(text)) return <span>{text}</span>;
  return (
    <details className="group">
      <summary className="cursor-pointer list-none [&::-webkit-details-marker]:hidden">
        <span className="group-open:hidden">{gist(text)}</span>{" "}
        <span className="text-xs font-medium whitespace-nowrap text-accent group-open:hidden">More</span>
        <span className="hidden text-xs font-medium text-accent group-open:inline">Less</span>
      </summary>
      <p className="whitespace-pre-line">{text}</p>
    </details>
  );
}
