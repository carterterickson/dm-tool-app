import Link from "next/link";
import { buttonQuiet, input } from "@/components/ui/styles";
import { typeDef } from "@/features/lore/registry";
import { quickAddStory } from "./actions";
import { StatusSelect } from "./status-select";
import type { SecretView, StoryRow, ThreadView } from "./prep";
import { EmptyState } from "@/components/ui/empty-state";

/** Threads board and secrets/clues list for one campaign (F-03.03, F-03.04). */
export function StoryBoard({
  worldId,
  campaignId,
  threads,
  secrets,
  clues,
}: {
  worldId: string;
  campaignId: string;
  threads: ThreadView[];
  secrets: SecretView[];
  clues: StoryRow[];
}) {
  const href = (id: string) => `/w/${worldId}/lore/${id}`;
  const groups = ["hot", "open", "cooling", "resolved", "dropped"];
  return (
    <div className="flex flex-col gap-8">
      <section className="flex flex-col gap-3" aria-labelledby="threads-h">
        <h2 id="threads-h" className="text-lg font-semibold">Threads</h2>
        <AddForm worldId={worldId} campaignId={campaignId} type="thread" placeholder="An open question, e.g. Who burned the mill?" />
        {threads.length === 0 && (
          <EmptyState compact icon="story" title="No threads yet" hint="Threads are the open questions your players chase. Add one above and it lands in Hot, Open or Cooling." />
        )}
        <div className={`grid gap-3 md:grid-cols-3 ${threads.length === 0 ? "hidden" : ""}`}>
          {groups.map((g) => {
            const list = threads.filter((t) => t.status === g || (g === "open" && !groups.includes(t.status)));
            if (list.length === 0 && ["resolved", "dropped"].includes(g)) return null;
            return (
              <div key={g} className="flex flex-col gap-2 rounded-lg bg-surface-2 p-2">
                <h3 className="px-1 eyebrow">
                  {g} ({list.length})
                </h3>
                {list.map((t) => (
                  <div key={t.id} className="flex flex-col gap-1 rounded-md border border-border bg-surface p-2">
                    <Link href={href(t.id)} className="text-sm font-medium hover:underline">
                      {t.name}
                    </Link>
                    <div className="flex items-center justify-between gap-2 text-xs text-muted">
                      <span className={t.stale ? "font-medium text-warn" : ""}>
                        {t.lastSession === null ? "never touched" : t.sessionsAgo === 0 ? "touched this session" : `last: session ${t.lastSession}`}
                        {t.stale && " · stale"}
                      </span>
                      <StatusSelect id={t.id} value={t.status} options={typeDef("thread").statuses} label={`Status of ${t.name}`} />
                    </div>
                  </div>
                ))}
              </div>
            );
          })}
        </div>
      </section>

      <section className="flex flex-col gap-3" aria-labelledby="secrets-h">
        <h2 id="secrets-h" className="text-lg font-semibold text-dm-only">Secrets and clues</h2>
        <AddForm worldId={worldId} campaignId={campaignId} type="secret" placeholder="A secret in one sentence" />
        <ul className="flex flex-col gap-2">
          {secrets.map((s) => {
            const mine = clues.filter((c) => c.fields.secret === s.id);
            return (
              <li key={s.id} className="flex flex-col gap-2 rounded-lg border border-dm-only-line bg-dm-only-soft p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Link href={href(s.id)} className="font-medium hover:underline">
                    <span className="mr-2 font-mono text-xs text-dm-only">{"●".repeat(s.importance)}</span>
                    {s.name}
                  </Link>
                  <span className="flex items-center gap-2 text-xs text-muted">
                    clues {s.clues.found}/{s.clues.total}
                    <StatusSelect id={s.id} value={s.status} options={typeDef("secret").statuses} label={`State of ${s.name}`} />
                  </span>
                </div>
                {s.fields.revealed_to && <p className="text-xs text-muted">Revealed to {s.fields.revealed_to} in session {s.fields.revealed_in}</p>}
                {mine.length > 0 && (
                  <ul className="flex flex-col gap-1 pl-4 text-sm">
                    {mine.map((c) => (
                      <li key={c.id} className="flex items-center justify-between gap-2">
                        <Link href={href(c.id)} className={c.status === "found" ? "text-muted line-through" : "hover:underline"}>
                          {c.name}
                        </Link>
                        <StatusSelect id={c.id} value={c.status} options={typeDef("clue").statuses} label={`Clue ${c.name}`} />
                      </li>
                    ))}
                  </ul>
                )}
                <AddForm worldId={worldId} campaignId={campaignId} type="clue" secretId={s.id} placeholder="Add a clue that points here" small />
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}

function AddForm({ worldId, campaignId, type, placeholder, secretId, small }: { worldId: string; campaignId: string; type: string; placeholder: string; secretId?: string; small?: boolean }) {
  return (
    <form action={quickAddStory} className="flex gap-2">
      <input type="hidden" name="worldId" value={worldId} />
      <input type="hidden" name="campaignId" value={campaignId} />
      <input type="hidden" name="type" value={type} />
      {secretId && <input type="hidden" name="secret" value={secretId} />}
      <label className="sr-only" htmlFor={`add-${type}-${secretId ?? ""}`}>
        New {typeDef(type).label}
      </label>
      <input id={`add-${type}-${secretId ?? ""}`} name="name" required maxLength={200} placeholder={placeholder} className={`${input} ${small ? "min-h-9 text-sm" : ""}`} />
      {type === "secret" && (
        <select name="importance" defaultValue="2" aria-label="Importance" className="min-h-11 sm:min-h-9 rounded-md border border-border bg-surface px-2 text-sm">
          <option value="1">●</option>
          <option value="2">●●</option>
          <option value="3">●●●</option>
        </select>
      )}
      <button className={`${buttonQuiet} shrink-0 ${small ? "min-h-9" : ""}`}>Add</button>
    </form>
  );
}
