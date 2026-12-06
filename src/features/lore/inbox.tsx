import { button, buttonQuiet } from "@/components/ui/styles";
import { Markdown, type Resolver } from "@/lib/markdown";
import { captureIdea, convertIdea, developIdea, discardIdea, fileIdea, mergeIdea } from "./actions";
import { HomePicker } from "./home-picker";
import { DEVELOP, SOURCES, sourceLabel } from "./intake";
import { LORE_TYPES, typeDef } from "./registry";
import { EmptyState } from "@/components/ui/empty-state";

export type Idea = { id: string; name: string; md: string; created_at: string; guesses?: string[]; fields?: Record<string, string> };

export type MergeTarget = { id: string; name: string; type: string };
export type AttachSession = { id: string; label: string };

const small = "min-h-9 min-w-0 rounded-md border border-border bg-surface px-2 text-sm";

/** Phone quick capture and triage (F-01.08): type, save, sort later. */
export function Inbox({
  worldId,
  ideas,
  resolve,
  targets = [],
  sessions = [],
}: {
  worldId: string;
  ideas: Idea[];
  resolve: Resolver;
  targets?: MergeTarget[];
  sessions?: AttachSession[];
}) {
  const pcs = targets.filter((t) => t.type === "pc").map((t) => ({ id: t.id, label: t.name }));
  const factions = targets.filter((t) => t.type === "faction").map((t) => ({ id: t.id, label: t.name }));
  const byType = new Map<string, MergeTarget[]>();
  for (const t of targets) byType.set(t.type, [...(byType.get(t.type) ?? []), t]);
  return (
    <div className="flex flex-col gap-6">
      <form action={captureIdea} className="flex flex-col gap-2">
        <input type="hidden" name="worldId" value={worldId} />
        <h1 className="text-2xl font-semibold tracking-tight">Ideas inbox</h1>
        <label htmlFor="capture" className="sr-only">
          Idea
        </label>
        <textarea
          id="capture"
          name="text"
          required
          rows={5}
          maxLength={4000}
          placeholder="An NPC, a twist, a line of dialogue… First line becomes the title."
          className="w-full rounded-md border border-border bg-surface px-3 py-2 text-base leading-relaxed placeholder:text-muted focus-visible:outline-2 focus-visible:outline-accent"
        />
        <div className="flex flex-wrap gap-2">
          <label className="sr-only" htmlFor="capture-source">
            Where it came from
          </label>
          <select id="capture-source" name="source" defaultValue="mine" className="min-h-11 sm:min-h-9 rounded-md border border-border bg-surface px-2 text-base sm:text-sm">
            {SOURCES.map((x) => (
              <option key={x.key} value={x.key}>
                {x.label}
              </option>
            ))}
          </select>
          <label className="sr-only" htmlFor="capture-from">
            Which player
          </label>
          <input id="capture-from" name="from" maxLength={80} placeholder="Which player? (optional)" className="min-h-11 sm:min-h-9 min-w-0 flex-1 rounded-md border border-border bg-surface px-2 text-base sm:text-sm placeholder:text-muted" />
        </div>
        <div className="flex gap-2">
          <label className="sr-only" htmlFor="capture-type">
            Save as
          </label>
          <select id="capture-type" name="type" className="min-h-11 sm:min-h-9 rounded-md border border-border bg-surface px-2 text-base sm:text-sm">
            <option value="inbox">Sort later</option>
            {LORE_TYPES.map((t) => (
              <option key={t.key} value={t.key}>
                {t.label}
              </option>
            ))}
          </select>
          <button className={`${button} flex-1`}>Save idea</button>
        </div>
      </form>

      <section className="flex flex-col gap-2" aria-labelledby="inbox-h">
        <h2 id="inbox-h" className="eyebrow">
          Inbox ({ideas.length})
        </h2>
        {ideas.length === 0 && <EmptyState compact icon="inbox" title="Inbox is empty" hint="Ideas you capture land here until you sort them." />}
        <ul className="flex flex-col gap-2">
          {ideas.map((i) => (
            <li key={i.id} className="flex flex-col gap-2 rounded-lg border border-border bg-surface p-3">
              {(i.fields?.source || i.fields?.parked) && (
                <p className="flex flex-wrap gap-1 text-xs">
                  {sourceLabel(i.fields ?? {}) && <span className="rounded border border-accent px-1.5 py-0.5 text-accent">{sourceLabel(i.fields ?? {})}</span>}
                  {i.fields?.parked && <span className="rounded border border-border px-1.5 py-0.5 text-muted">Parked {i.fields.parked}</span>}
                </p>
              )}
              {i.guesses && <p className="font-medium">{i.name}</p>}
              <Markdown text={i.md || i.name} resolve={resolve} />
              {i.guesses && (
                <div className="flex flex-col gap-1">
                  <p className="text-xs text-muted">Imported page. What is it?</p>
                  <div className="flex flex-wrap gap-2">
                    {i.guesses.filter((g) => g !== "inbox").map((g) => (
                      <form key={g} action={fileIdea}>
                        <input type="hidden" name="id" value={i.id} />
                        <input type="hidden" name="worldId" value={worldId} />
                        <input type="hidden" name="type" value={g} />
                        <button className={`${button} min-h-11 px-4`}>{typeDef(g).label}</button>
                      </form>
                    ))}
                  </div>
                </div>
              )}
              <div className="flex flex-wrap items-center gap-2">
                <form action={convertIdea} className="flex gap-2">
                  <input type="hidden" name="id" value={i.id} />
                  <input type="hidden" name="worldId" value={worldId} />
                  <label className="sr-only" htmlFor={`t-${i.id}`}>
                    Make it a
                  </label>
                  <select id={`t-${i.id}`} name="type" className="min-h-9 rounded-md border border-border bg-surface px-2 text-sm">
                    {LORE_TYPES.map((t) => (
                      <option key={t.key} value={t.key}>
                        {t.label}
                      </option>
                    ))}
                  </select>
                  <button className={`${buttonQuiet} min-h-9`}>Make it real</button>
                </form>
                <form action={discardIdea}>
                  <input type="hidden" name="id" value={i.id} />
                  <input type="hidden" name="worldId" value={worldId} />
                  <button className="min-h-9 px-2 text-sm text-muted hover:underline">Discard</button>
                </form>
              </div>
              {DEVELOP.some((d) => i.fields?.[d.key]) && (
                <dl className="grid grid-cols-[auto_1fr] gap-x-2 text-xs">
                  {DEVELOP.filter((d) => i.fields?.[d.key]).map((d) => (
                    <div key={d.key} className="contents">
                      <dt className="text-muted">{d.label}</dt>
                      <dd>{i.fields![d.key]}</dd>
                    </div>
                  ))}
                </dl>
              )}
              <details className="text-sm">
                <summary className="min-h-9 cursor-pointer py-2 text-muted">Develop it…</summary>
                <form action={developIdea} className="flex flex-col gap-2 pt-1">
                  <input type="hidden" name="id" value={i.id} />
                  <input type="hidden" name="worldId" value={worldId} />
                  {DEVELOP.map((d) => (
                    <label key={d.key} className="flex flex-col gap-0.5 text-xs text-muted">
                      {d.label}
                      <input name={d.key} defaultValue={i.fields?.[d.key] ?? ""} maxLength={600} className={`${small} text-text`} />
                    </label>
                  ))}
                  <button className={`${buttonQuiet} min-h-9 self-start`}>Save answers</button>
                </form>
              </details>
              <details className="text-sm">
                <summary className="min-h-9 cursor-pointer py-2 text-muted">Give it a home…</summary>
                <div className="flex flex-col gap-2 pt-1">
                  <HomePicker id={i.id} worldId={worldId} sessions={sessions.map((x) => ({ id: x.id, label: x.label }))} pcs={pcs} factions={factions} />
                  <p className="text-xs text-muted">Every home but Park takes the idea out of the inbox. Parked ideas show on the idea shelf in prep step 4.</p>
                </div>
              </details>
              {targets.length > 0 && (
                <details className="text-sm">
                  <summary className="min-h-9 cursor-pointer py-2 text-muted">Merge into an entry…</summary>
                  <div className="flex flex-col gap-2 pt-1">
                    {targets.length > 0 && (
                      <form action={mergeIdea} className="flex gap-2">
                        <input type="hidden" name="id" value={i.id} />
                        <input type="hidden" name="worldId" value={worldId} />
                        <label className="sr-only" htmlFor={`m-${i.id}`}>
                          Merge into
                        </label>
                        <select id={`m-${i.id}`} name="targetId" required defaultValue="" className={`${small} flex-1`}>
                          <option value="" disabled>
                            Merge into…
                          </option>
                          {[...byType].map(([type, list]) => (
                            <optgroup key={type} label={typeDef(type).plural}>
                              {list.map((t) => (
                                <option key={t.id} value={t.id}>
                                  {t.name}
                                </option>
                              ))}
                            </optgroup>
                          ))}
                        </select>
                        <button className={`${buttonQuiet} min-h-9 shrink-0`}>Merge</button>
                      </form>
                    )}
                    <p className="text-xs text-muted">Merging adds the idea to the entry&apos;s DM-only notes and removes it from the inbox.</p>
                  </div>
                </details>
              )}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
