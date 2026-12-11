import Link from "next/link";
import { buttonQuiet, input } from "@/components/ui/styles";
import { typeDef } from "@/features/lore/registry";
import { editHref } from "@/lib/back-path";
import { quickAddStory } from "./actions";
import { ClueTick } from "./clue-tick";
import { StatusSelect } from "./status-select";
import type { SecretView, StoryRow, ThreadView } from "./prep";
import { EmptyState } from "@/components/ui/empty-state";
import { SecretAi, SecretClueAi } from "@/features/story/secret-ai";
import { CLUES_FOR, IMPORTANCE, type Importance } from "@/features/story/ai-parse";

const HEAT = ["hot", "open", "cooling", "resolved", "dropped"];
const heatDot: Record<string, string> = { hot: "heat-3", open: "heat-2", cooling: "heat-1" };
const lvl = (n: number) => Math.min(3, Math.max(1, Math.round(n) || 2)) as Importance;

/**
 * Threads and secrets as list and detail (Carter's pick C, Dec 11, cards #568 and #580): every thread
 * and secret in a short list on the left; the one picked (?pick=<id>) opens on the right with its
 * clues, tick boxes to mark them found, and AI to suggest more. On a phone the list sits on top.
 */
export function StoryBoard({
  worldId,
  campaignId,
  threads,
  secrets,
  clues,
  pick,
  base,
  preview = false,
}: {
  worldId: string;
  campaignId: string;
  threads: ThreadView[];
  secrets: SecretView[];
  clues: StoryRow[];
  /** The picked thread or secret id, or "new-secret" / "new-thread". */
  pick?: string;
  /** This page's path, for the list's links and the editor's way back. */
  base: string;
  /** Dev preview: canned AI options, nothing saved. */
  preview?: boolean;
}) {
  const hrefTo = (p: string) => `${base}?pick=${encodeURIComponent(p)}#story-detail`;
  const sortedThreads = [...threads].sort((a, b) => rank(a.status) - rank(b.status));
  const open = secrets.filter((s) => s.status !== "revealed");
  const chosen = pick ?? open[0]?.id ?? secrets[0]?.id ?? (threads.length ? sortedThreads[0].id : "new-secret");
  const secret = secrets.find((s) => s.id === chosen);
  const thread = threads.find((t) => t.id === chosen);
  const back = `${base}?pick=${encodeURIComponent(chosen)}`;
  return (
    <div className="grid items-start gap-5 lg:grid-cols-[18rem_minmax(0,1fr)]">
      <nav aria-label="Threads and secrets" className="flex flex-col gap-4 lg:sticky lg:top-4">
        <ListHead id="threads-h" title="Threads" add={hrefTo("new-thread")} addLabel="New thread" current={chosen === "new-thread"} />
        {threads.length === 0 ? (
          <p className="px-2 text-sm text-muted">No threads yet. Threads are the open questions your players chase.</p>
        ) : (
          <ul className="-mt-2 flex flex-col">
            {sortedThreads.map((t) => (
              <li key={t.id}>
                <ListLink href={hrefTo(t.id)} current={t.id === chosen} dim={["resolved", "dropped"].includes(t.status)}>
                  <span aria-hidden className={`size-2 shrink-0 rounded-full ${heatDot[t.status] ?? "bg-border"}`} />
                  <span className="min-w-0 flex-1">{t.name}</span>
                  <span className={`shrink-0 text-xs ${t.stale ? "text-warn" : "text-muted"}`}>{t.stale ? "stale" : t.status}</span>
                </ListLink>
              </li>
            ))}
          </ul>
        )}
        <ListHead id="secrets-h" title="Secrets and clues" gold add={hrefTo("new-secret")} addLabel="New secret" current={chosen === "new-secret"} />
        <p className="-mt-3 px-2 text-xs text-muted">Only you see these. Dots show how much each matters.</p>
        {secrets.length === 0 ? (
          <p className="px-2 text-sm text-muted">No secrets yet.</p>
        ) : (
          <ul className="-mt-2 flex flex-col">
            {secrets.map((s) => {
              const need = CLUES_FOR[lvl(s.importance)];
              return (
                <li key={s.id}>
                  <ListLink href={hrefTo(s.id)} current={s.id === chosen} dim={s.status === "revealed"}>
                    <Dots n={s.importance} />
                    <span className="min-w-0 flex-1">{s.name}</span>
                    <span className={`shrink-0 text-xs ${s.status !== "revealed" && s.clues.total < need ? "font-semibold text-warn" : "text-muted"}`} title={`${s.clues.found} of ${s.clues.total} clues found`}>
                      {s.status === "revealed" ? "revealed" : `${s.clues.found}/${s.clues.total}`}
                    </span>
                  </ListLink>
                </li>
              );
            })}
          </ul>
        )}
        <Link href={hrefTo("new-secret")} className={`${buttonQuiet} gap-1.5 text-accent`}>
          ✦ Suggest secrets with AI
        </Link>
      </nav>

      <section id="story-detail" aria-label="Picked thread or secret" className="flex min-w-0 scroll-mt-4 flex-col gap-4">
        {chosen === "new-secret" && (
          <Panel tone="dm" title="New secret" hint="Write one yourself, or let AI suggest secrets that fit your campaign. Key secrets come with 3 clues, Useful with 2, Minor with 1.">
            <AddForm worldId={worldId} campaignId={campaignId} type="secret" placeholder="A secret in one sentence" />
            <SecretAi
              worldId={worldId}
              campaignId={campaignId}
              secrets={open.map((s) => ({ name: s.name, importance: s.importance }))}
              threads={threads.filter((t) => !["resolved", "dropped"].includes(t.status)).map((t) => t.name)}
              preview={preview}
            />
          </Panel>
        )}
        {chosen === "new-thread" && (
          <Panel title="New thread" hint="An open question the players are chasing. New threads start as Open.">
            <AddForm worldId={worldId} campaignId={campaignId} type="thread" placeholder="An open question, e.g. Who burned the mill?" />
          </Panel>
        )}
        {secret && <SecretDetail key={secret.id} worldId={worldId} campaignId={campaignId} secret={secret} clues={clues.filter((c) => c.fields.secret === secret.id)} back={back} preview={preview} />}
        {thread && (
          <Panel
            key={thread.id}
            title={thread.name}
            eyebrow={
              <span className="inline-flex items-center gap-1.5">
                <span aria-hidden className={`size-2 rounded-full ${heatDot[thread.status] ?? "bg-border"}`} />
                Thread
              </span>
            }
            right={
              <>
                <Link href={editHref(worldId, thread.id, back)} className={buttonQuiet}>
                  Edit
                </Link>
                <StatusSelect id={thread.id} value={thread.status} options={typeDef("thread").statuses} label={`Status of ${thread.name}`} />
              </>
            }
          >
            {thread.summary && <p className="story">{thread.summary}</p>}
            <p className={`text-sm ${thread.stale ? "font-medium text-warn" : "text-muted"}`}>
              {thread.lastSession === null ? "Not touched in a session yet." : thread.sessionsAgo === 0 ? "Touched this session." : `Last touched in session ${thread.lastSession}.`}
              {thread.stale && " Going stale: bring it back, or let it cool."}
            </p>
          </Panel>
        )}
        {!secret && !thread && !chosen.startsWith("new-") && (
          <EmptyState compact icon="story" title="Pick a thread or secret" hint="Choose one from the list to see its clues and status." />
        )}
      </section>
    </div>
  );
}

function SecretDetail({ worldId, campaignId, secret: s, clues, back, preview }: { worldId: string; campaignId: string; secret: SecretView; clues: StoryRow[]; back: string; preview: boolean }) {
  const n = lvl(s.importance);
  const need = CLUES_FOR[n];
  const found = clues.filter((c) => c.status === "found").length;
  const short = Math.max(0, need - clues.length);
  return (
    <Panel
      tone="dm"
      title={s.name}
      eyebrow={
        <span className="inline-flex items-center gap-1.5 text-dm-only">
          <Dots n={s.importance} /> {IMPORTANCE[n]} secret
        </span>
      }
      right={
        <>
          <Link href={editHref(worldId, s.id, back)} className={buttonQuiet}>
            Edit
          </Link>
          <StatusSelect id={s.id} value={s.status} options={typeDef("secret").statuses} label={`State of ${s.name}`} />
        </>
      }
    >
      {s.summary && <p className="story text-muted">{s.summary}</p>}
      {s.fields.revealed_to && (
        <p className="text-sm text-muted">
          Revealed to {s.fields.revealed_to} in session {s.fields.revealed_in}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className="flex gap-1" aria-hidden>
          {Array.from({ length: Math.max(need, clues.length) }, (_, i) => (
            <span key={i} className={`h-1.5 w-5 rounded-full border ${i < found ? "border-good bg-good" : i < clues.length ? "border-accent/50 bg-accent/30" : "border-border bg-surface-2"}`} />
          ))}
        </span>
        <span className="text-sm">
          {found} of {clues.length} clue{clues.length === 1 ? "" : "s"} found
        </span>
        <span className={`ml-auto rounded-full px-2 py-0.5 text-xs font-semibold ${short ? "bg-warn/15 text-warn" : "bg-good/15 text-good"}`}>
          {short ? `needs ${short} more clue${short === 1 ? "" : "s"}` : `${clues.length} clue${clues.length === 1 ? "" : "s"} ✓`}
        </span>
      </div>
      <div className="flex flex-col">
        <h3 className="eyebrow">Clues</h3>
        {clues.length === 0 && <p className="py-2 text-sm text-muted">No clues yet. A {IMPORTANCE[n]} secret needs {need}.</p>}
        <ul className="flex flex-col">
          {clues.map((c) => (
            <li key={c.id} className="flex items-start gap-3 border-b border-dm-only-line/60 py-2.5 last:border-b-0">
              <span className="pt-0.5">
                <ClueTick id={c.id} found={c.status === "found"} name={c.name} />
              </span>
              <div className="min-w-0 flex-1">
                <Link href={`/w/${worldId}/lore/${c.id}`} className={`text-sm ${c.status === "found" ? "text-muted line-through" : c.status === "lost" ? "text-muted italic" : "hover:underline"}`}>
                  {c.name}
                </Link>
                <p className={`text-xs ${c.fields.where ? "text-muted" : "text-warn"}`}>
                  {c.fields.where || "Where can they find it? Not set yet"}
                  {c.status === "lost" && " · lost"}
                </p>
              </div>
              <Link href={editHref(worldId, c.id, back)} className="shrink-0 text-xs font-semibold text-accent hover:underline" aria-label={`Edit ${c.name}`}>
                Edit
              </Link>
            </li>
          ))}
        </ul>
      </div>
      <AddForm worldId={worldId} campaignId={campaignId} type="clue" secretId={s.id} placeholder="Add a clue that points here" small />
      {s.status !== "revealed" && (
        <SecretClueAi worldId={worldId} campaignId={campaignId} secret={{ id: s.id, name: s.name, summary: s.summary ?? "", importance: s.importance }} clues={clues.map((c) => c.name)} preview={preview} />
      )}
    </Panel>
  );
}

function rank(status: string) {
  const i = HEAT.indexOf(status);
  return i < 0 ? 1 : i;
}

function Dots({ n }: { n: number }) {
  const k = lvl(n);
  return (
    <span className="shrink-0 font-mono text-xs tracking-wider text-dm-only" aria-label={`importance ${k}`}>
      {"●".repeat(k)}
      <span className="opacity-30">{"●".repeat(3 - k)}</span>
    </span>
  );
}

function ListHead({ id, title, add, addLabel, gold, current }: { id: string; title: string; add: string; addLabel: string; gold?: boolean; current: boolean }) {
  return (
    <div className="flex items-center justify-between gap-2 px-2">
      <h2 id={id} className={`text-base font-semibold ${gold ? "text-dm-only" : ""}`}>
        {title}
      </h2>
      <Link href={add} aria-current={current ? "page" : undefined} className="inline-flex min-h-9 items-center rounded-md px-2 text-sm font-semibold text-accent hover:bg-surface-2 aria-[current=page]:bg-accent-soft">
        ＋ {addLabel.split(" ")[0]}
        <span className="sr-only"> {addLabel.split(" ").slice(1).join(" ")}</span>
      </Link>
    </div>
  );
}

function ListLink({ href, current, dim, children }: { href: string; current: boolean; dim?: boolean; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      scroll={false}
      aria-current={current ? "page" : undefined}
      className={`flex min-h-11 items-center gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-surface-2 aria-[current=page]:bg-accent-soft aria-[current=page]:font-semibold aria-[current=page]:text-accent sm:min-h-9 ${dim ? "opacity-60" : ""}`}
    >
      {children}
    </Link>
  );
}

function Panel({ title, eyebrow, hint, right, tone, children }: { title: string; eyebrow?: React.ReactNode; hint?: string; right?: React.ReactNode; tone?: "dm"; children: React.ReactNode }) {
  return (
    <article aria-label={title} className={`flex flex-col gap-4 rounded-xl border p-4 shadow-[var(--shadow-card)] sm:p-5 ${tone === "dm" ? "border-dm-only-line bg-dm-only-soft" : "border-border bg-surface"}`}>
      <div className="flex flex-wrap items-start gap-3">
        <div className="flex min-w-0 flex-1 basis-64 flex-col gap-1">
          {eyebrow && <span className="text-xs font-semibold">{eyebrow}</span>}
          <h2 className="font-display text-xl leading-snug font-semibold">{title}</h2>
          {hint && <p className="text-sm text-muted">{hint}</p>}
        </div>
        {right && <div className="flex shrink-0 flex-wrap items-center gap-2">{right}</div>}
      </div>
      {children}
    </article>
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
      <input id={`add-${type}-${secretId ?? ""}`} name="name" required maxLength={200} placeholder={placeholder} className={`${input} ${small ? "min-h-9 sm:text-sm" : ""}`} />
      {type === "secret" && (
        <select name="importance" defaultValue="2" aria-label="Importance" className="min-h-11 sm:min-h-9 rounded-md border border-border bg-surface px-2 text-base sm:text-sm">
          <option value="1">● Minor</option>
          <option value="2">●● Useful</option>
          <option value="3">●●● Key</option>
        </select>
      )}
      <button className={`${buttonQuiet} shrink-0 ${small ? "min-h-9" : ""}`}>Add</button>
    </form>
  );
}
