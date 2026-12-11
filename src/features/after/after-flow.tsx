"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { button, buttonQuiet, input, label as labelCls, select, textarea } from "@/components/ui/styles";
import { MentionTextarea } from "@/features/lore/mention-textarea";
import { makeResolver } from "@/features/lore/resolver";
import type { SearchEntry } from "@/features/lore/search";
import { Markdown } from "@/lib/markdown";
import {
  buildUpdates,
  cooldownNotes,
  describe,
  NEW_ENTRY_TYPES,
  newEntries,
  nextUpdate,
  plainRecap,
  recapEditable,
  PROMPTS,
  stepDone,
  STEPS,
  type After,
  type ShelfChoice,
  type StepKey,
  type Update,
  type Verdict,
} from "./after";
import type { RecapDraft } from "./actions";
import { Transcriber, type Engine } from "./transcriber";

export type AfterApi = {
  save: (sessionId: string, after: After) => Promise<unknown>;
  answer: (sessionId: string, u: Update, v: Verdict) => Promise<unknown>;
  draft: (input: { sessionId: string; transcript?: string; after?: After }) => Promise<RecapDraft>;
  saveRecap: (sessionId: string, recap: string) => Promise<unknown>;
  share: (sessionId: string) => Promise<unknown>;
  finish: (sessionId: string, after: After) => Promise<{ href: string }>;
};

type Props = {
  sessionId: string;
  worldId: string;
  title: string;
  initial: After;
  pcs: { id: string; name: string }[];
  absent: string[];
  /** Cards from the table log (built on the server); AI cards are added on top. */
  base: Parameters<typeof buildUpdates>[0];
  tapLines: string[];
  logDraft: string;
  recap: string;
  sharedAt: string | null;
  unused: { id: string; name: string; sub: string }[];
  threads: { id: string; name: string; status: string }[];
  index: SearchEntry[];
  ai: { ready: boolean; why?: string };
  /** Speech-to-text for the laptop recording; defaults to Whisper in the browser. */
  engine?: Engine;
  api: AfterApi;
  /** Renown changes from tonight, shown at the top of the World updates step (review #452). */
  renown?: ReactNode;
};

const box = "flex flex-col gap-3 rounded-lg border border-border bg-surface p-4";
const transcriptKey = (id: string) => `dm-after-transcript:${id}`;

export function AfterFlow(p: Props) {
  const router = useRouter();
  const [after, setAfter] = useState<After>(p.initial);
  const [transcript, setTranscript] = useState("");
  const [recap, setRecap] = useState(p.recap);
  const [sharedAt, setSharedAt] = useState(p.sharedAt);
  const [busy, setBusy] = useState<string | null>(null);
  /** Entries added from "New in the world" this visit, by key, so each row links to its page. */
  const [made, setMade] = useState<Record<string, string>>({});
  const [note, setNote] = useState<string | null>(null);
  const [saved, setSaved] = useState<"saved" | "saving" | "error">("saved");
  const firstSave = useRef(true);
  const firstRecap = useRef(true);
  const resolve = makeResolver(p.worldId, p.index);
  // Players read the recap, so @ never offers a secret they haven't learned yet.
  const recapIndex = useMemo(() => p.index.filter((e) => e.type !== "secret" || e.status === "revealed"), [p.index]);

  // The transcript stays in this browser: never uploaded, only sent to the AI when you draft.
  useEffect(() => {
    let live = true;
    // Read after hydration so the server and first client render match.
    void Promise.resolve().then(() => {
      try {
        const t = localStorage.getItem(transcriptKey(p.sessionId));
        if (live && t) setTranscript(t);
      } catch {}
    });
    return () => {
      live = false;
    };
  }, [p.sessionId]);
  const keepTranscript = (t: string) => {
    setTranscript(t);
    try {
      if (t) localStorage.setItem(transcriptKey(p.sessionId), t);
      else localStorage.removeItem(transcriptKey(p.sessionId));
    } catch {}
  };

  // Autosave the flow and the recap.
  const { save, saveRecap } = p.api;
  useEffect(() => {
    if (firstSave.current) {
      firstSave.current = false;
      return;
    }
    const t = setTimeout(() => {
      setSaved("saving");
      save(p.sessionId, after).then(() => setSaved("saved"), () => setSaved("error"));
    }, 700);
    return () => clearTimeout(t);
  }, [after, p.sessionId, save]);
  useEffect(() => {
    if (firstRecap.current) {
      firstRecap.current = false;
      return;
    }
    const t = setTimeout(() => {
      setSaved("saving");
      saveRecap(p.sessionId, recap).then(() => setSaved("saved"), () => setSaved("error"));
    }, 700);
    return () => clearTimeout(t);
  }, [recap, p.sessionId, saveRecap]);

  const updates = useMemo(() => buildUpdates({ ...p.base, extra: after.extra }), [p.base, after.extra]);
  const shelfIds = [...p.unused.map((b) => `block:${b.id}`), ...p.threads.map((t) => `thread:${t.id}`)];
  const state = { transcript: transcript.trim().length > 0, after, recap, updates, sharedAt, shelfIds };
  const at = STEPS.findIndex((s) => s.key === after.step);
  const go = (step: StepKey) => {
    setNote(null);
    setAfter((a) => ({ ...a, step }));
  };
  const setCool = (patch: Partial<After["cooldown"]>) => setAfter((a) => ({ ...a, cooldown: { ...a.cooldown, ...patch } }));

  async function draftAi() {
    setBusy("ai");
    setNote(null);
    const res = await p.api.draft({ sessionId: p.sessionId, transcript: transcript.trim() || undefined, after }).catch(() => ({ ok: false as const, error: "The AI couldn't be reached. Try again, or draft without AI." }));
    setBusy(null);
    if (!res.ok) return setNote(res.error);
    // The server already saved the new cards, so show them whatever happens to the recap.
    const n = res.added.filter((u) => u.kind !== "new_entry").length;
    const names = res.added.length - n;
    setAfter((a) => ({ ...a, extra: [...a.extra, ...res.added.filter((u) => !a.extra.some((x) => x.key === u.key))] }));
    const cards = [n ? ` ${n} world ${n === 1 ? "update" : "updates"} added to the next step.` : "", names ? ` ${names} new ${names === 1 ? "name" : "names"} to add to your wiki.` : ""].join("");
    if (recap.trim() && !window.confirm("Replace your recap with the AI draft?")) return setNote(`Kept your recap.${cards}`);
    setRecap(res.recap);
    setNote(`Drafted.${cards} Edit anything that's off.`);
  }

  function draftPlain() {
    const text = plainRecap({ taps: p.tapLines, cooldown: cooldownNotes(after.cooldown, p.pcs), logDraft: p.logDraft });
    if (recap.trim() && !window.confirm("Replace your recap with a fresh draft?")) return;
    setRecap(text);
    setNote("Drafted from the table log, your taps and the cooldown. Edit anything that's off.");
  }

  async function answer(u: Update, v: Verdict) {
    setBusy(u.key);
    try {
      await p.api.answer(p.sessionId, u, v);
      setAfter((a) => ({ ...a, updates: { ...a.updates, [u.key]: v } }));
    } catch {
      setNote("That didn't save. Try again.");
    }
    setBusy(null);
  }

  async function share() {
    setBusy("share");
    try {
      await p.api.saveRecap(p.sessionId, recap);
      await p.api.share(p.sessionId);
      setSharedAt(new Date().toISOString());
    } catch {
      setNote("Sharing didn't work. Try again.");
    }
    setBusy(null);
  }

  async function finish() {
    setBusy("finish");
    try {
      // Save what's on screen first: the recap autosave may not have fired yet.
      await p.api.saveRecap(p.sessionId, recap);
      const r = await p.api.finish(p.sessionId, after);
      router.push(r.href);
    } catch {
      setBusy(null);
      setNote("Finishing didn't work. Try again.");
    }
  }

  const fresh = newEntries(after.extra, []);
  const current = nextUpdate(updates, after.updates);
  const answered = updates.filter((u) => after.updates[u.key]);
  const step = STEPS[at];

  return (
    <div className="grid gap-5 lg:grid-cols-[14rem_minmax(0,1fr)]">
      <nav aria-label="After the session steps" className="flex flex-col gap-2 lg:sticky lg:top-20 lg:self-start">
        <label className="flex flex-col gap-1 text-sm lg:hidden">
          <span className="eyebrow">Step {at + 1} of {STEPS.length}</span>
          <select className={select} value={after.step} onChange={(e) => go(e.target.value as StepKey)} aria-label="Go to step">
            {STEPS.map((s, n) => (
              <option key={s.key} value={s.key}>
                {n + 1}. {s.title}
                {stepDone(s.key, state) ? " ✓" : ""}
              </option>
            ))}
          </select>
        </label>
        <ol className="hidden flex-col gap-1 lg:flex">
          {STEPS.map((s, n) => {
            const done = stepDone(s.key, state);
            const on = s.key === after.step;
            return (
              <li key={s.key}>
                <button
                  type="button"
                  onClick={() => go(s.key)}
                  aria-current={on ? "step" : undefined}
                  className={`flex min-h-9 w-full items-center gap-2 rounded-md px-2 text-left text-sm ${on ? "bg-accent-soft font-semibold" : "text-muted hover:bg-surface-2 hover:text-text"}`}
                >
                  <span aria-hidden className={`grid size-5 shrink-0 place-items-center rounded-full text-[11px] font-semibold tabular-nums ${done ? "bg-accent text-bg" : "border border-border"}`}>
                    {done ? "✓" : n + 1}
                  </span>
                  {s.title}
                  {done && <span className="sr-only"> (done)</span>}
                </button>
              </li>
            );
          })}
        </ol>
        <p className="text-xs text-muted" role="status">
          {saved === "saving" ? "Saving…" : saved === "error" ? "Couldn't save. Check your connection." : "Saved"}
        </p>
      </nav>

      <section aria-labelledby="after-step-h" className="flex min-w-0 flex-col gap-4">
        <h2 id="after-step-h" className="text-xl font-semibold tracking-tight">
          {at + 1}. {step.title}
        </h2>

        {after.step === "transcript" && (
          <>
            <Transcriber sessionId={p.sessionId} onText={keepTranscript} engine={p.engine} />
            <div className={box}>
              <label className={labelCls} htmlFor="after-transcript">
                Transcript
                <span className="font-normal text-muted">Paste it, or open a text, .vtt or .srt file from your phone app. It stays in this browser; only the AI draft reads it.</span>
              </label>
              <textarea id="after-transcript" className={`${textarea} min-h-40 font-mono sm:text-sm`} value={transcript} onChange={(e) => keepTranscript(e.target.value)} placeholder="DM: You push open the door of the Drowned Eel…" />
              <div className="flex flex-wrap items-center gap-2">
                <label className={`${buttonQuiet} cursor-pointer`}>
                  Open a file
                  <input
                    type="file"
                    accept=".txt,.vtt,.srt,.md,text/plain"
                    className="sr-only"
                    onChange={async (e) => {
                      const f = e.target.files?.[0];
                      if (f) keepTranscript(await f.text());
                    }}
                  />
                </label>
                {transcript && (
                  <span className="text-sm text-muted">{transcript.trim().split(/\s+/).length.toLocaleString()} words</span>
                )}
              </div>
            </div>
          </>
        )}

        {after.step === "cooldown" && (
          <>
            <div className={box}>
              <h3 className="font-semibold">Players&apos; round: one star, one wish</h3>
              <p className="-mt-2 text-sm text-muted">Go round the table. Each player says one thing they loved tonight and one thing they want next time. You type.</p>
              {p.pcs.length === 0 && <p className="text-sm text-muted">No player characters in this campaign yet.</p>}
              <ul className="flex flex-col gap-3">
                {p.pcs.map((pc) => {
                  const sw = after.cooldown.stars[pc.id] ?? { star: "", wish: "" };
                  const set = (k: "star" | "wish", v: string) => setCool({ stars: { ...after.cooldown.stars, [pc.id]: { ...sw, [k]: v } } });
                  return (
                    <li key={pc.id} className="grid gap-2 sm:grid-cols-[8rem_1fr_1fr] sm:items-center">
                      <span className="font-medium">
                        {pc.name}
                        {p.absent.includes(pc.id) && <span className="text-xs font-normal text-muted"> · missed it</span>}
                      </span>
                      <input className={input} aria-label={`${pc.name}: star`} placeholder="★ Loved…" value={sw.star} onChange={(e) => set("star", e.target.value)} />
                      <input className={input} aria-label={`${pc.name}: wish`} placeholder="Wish for next time…" value={sw.wish} onChange={(e) => set("wish", e.target.value)} />
                    </li>
                  );
                })}
              </ul>
            </div>
            <div className={box}>
              <h3 className="font-semibold">Your three questions</h3>
              {PROMPTS.map((q) => (
                <label key={q.key} className={labelCls}>
                  {q.label}
                  <span className="font-normal text-muted">{q.hint}</span>
                  <textarea className={`${textarea} min-h-16`} value={after.cooldown[q.key]} onChange={(e) => setCool({ [q.key]: e.target.value })} />
                </label>
              ))}
            </div>
          </>
        )}

        {after.step === "recap" && (
          <>
            <div className={box}>
              <div className="flex flex-wrap items-center gap-2">
                {p.ai.ready ? (
                  <button type="button" className={button} disabled={busy === "ai"} onClick={draftAi}>
                    {busy === "ai" ? "Drafting… (up to a few minutes)" : "Draft with AI"}
                  </button>
                ) : null}
                <button type="button" className={p.ai.ready ? buttonQuiet : button} onClick={draftPlain}>
                  Draft without AI
                </button>
                {!p.ai.ready && p.ai.why && <span className="text-sm text-muted">AI is off: {p.ai.why}</span>}
              </div>
              <p className="text-sm text-muted">
                Reads {transcript.trim() ? "your transcript, " : ""}
                {p.tapLines.length} outcome {p.tapLines.length === 1 ? "tap" : "taps"} from Run, the table log and your cooldown.
              </p>
              {p.tapLines.length > 0 && (
                <details className="text-sm">
                  <summary className="cursor-pointer text-muted">What you tapped in Run</summary>
                  <ol className="mt-2 flex list-decimal flex-col gap-1 pl-5">
                    {p.tapLines.map((t, n) => (
                      <li key={n}>{t}</li>
                    ))}
                  </ol>
                </details>
              )}
            </div>
            <label className={labelCls} htmlFor="after-recap">
              Recap
              <span className="font-normal text-muted">Written for a player who missed it.</span>
            </label>
            <MentionTextarea
              id="after-recap"
              label="Recap"
              value={recapEditable(recap)}
              onChange={setRecap}
              index={recapIndex}
              worldId={p.worldId}
              readOnly={busy === "ai"}
              className="min-h-56"
              placeholder="Type @ and a name to link a wiki page."
            />
            {recap.trim() && (
              <div className={box}>
                <span className="eyebrow">How players will see it</span>
                <Markdown text={recap} resolve={resolve} className="flex flex-col gap-1.5 text-sm leading-relaxed" />
              </div>
            )}
          </>
        )}

        {after.step === "updates" && (
          <>
            {p.renown}
            {fresh.length > 0 && (
              <NewInWorld
                rows={fresh}
                verdicts={after.updates}
                made={made}
                worldId={p.worldId}
                busy={busy}
                onAnswer={async (u, v) => {
                  setBusy(u.key);
                  try {
                    const r = (await p.api.answer(p.sessionId, u, v)) as { id?: string } | undefined;
                    if (r?.id) setMade((m) => ({ ...m, [u.key]: r.id! }));
                    setAfter((a) => ({ ...a, updates: { ...a.updates, [u.key]: v } }));
                  } catch {
                    setNote("That didn't save. Try again.");
                  }
                  setBusy(null);
                }}
              />
            )}
            {updates.length === 0 ? (
              fresh.length > 0 ? null : 
              <p className={`${box} text-sm text-muted`}>Nothing to update from tonight&apos;s log. Draft the recap with AI to get suggestions from the transcript.</p>
            ) : current ? (
              <UpdateCard u={current} n={answered.length + 1} total={updates.length} busy={busy === current.key} onAnswer={(v) => answer(current, v)} />
            ) : (
              <p className={`${box} text-sm`}>All {updates.length} updates answered.</p>
            )}
            {answered.length > 0 && (
              <details className="text-sm" open={!current}>
                <summary className="cursor-pointer text-muted">Answered ({answered.length})</summary>
                <ul className="mt-2 flex flex-col divide-y divide-border rounded-md border border-border bg-surface">
                  {answered.map((u) => {
                    const d = describe(u);
                    return (
                      <li key={u.key} className="flex flex-wrap items-center gap-2 px-3 py-2">
                        <span className="eyebrow">{d.label}</span>
                        <span className="min-w-0 flex-1">{d.title}</span>
                        <span className={after.updates[u.key] === "accepted" ? "font-medium text-accent" : "text-muted"}>{after.updates[u.key] === "accepted" ? "Done" : "Skipped"}</span>
                      </li>
                    );
                  })}
                </ul>
              </details>
            )}
          </>
        )}

        {after.step === "share" && (
          <div className={box}>
            {recap.trim() ? (
              <Markdown text={recap} resolve={resolve} className="flex flex-col gap-1.5 text-sm leading-relaxed" />
            ) : (
              <p className="text-sm text-muted">Write the recap first.</p>
            )}
            {p.absent.length > 0 && (
              <p className="text-sm">
                Missed tonight: <strong>{p.pcs.filter((pc) => p.absent.includes(pc.id)).map((pc) => pc.name).join(", ")}</strong>. The recap catches them up.
              </p>
            )}
            <div className="flex flex-wrap items-center gap-2">
              <button type="button" className={sharedAt ? buttonQuiet : button} disabled={!recap.trim() || busy === "share"} onClick={share}>
                {sharedAt ? "Share again" : "Share with players"}
              </button>
              <span className="text-sm text-muted">{sharedAt ? "Shared. Players see it in their portal." : "Players see it in their portal and get a notice."}</span>
            </div>
          </div>
        )}

        {after.step === "shelf" && (
          <>
            <ShelfList
              title="Blocks you didn't use"
              empty="Every block got played, or Run had no blocks tonight."
              rows={p.unused.map((b) => ({ key: `block:${b.id}`, name: b.name, sub: b.sub }))}
              nextLabel="Next session"
              shelf={after.shelf}
              onPick={(k, v) => setAfter((a) => ({ ...a, shelf: { ...a.shelf, [k]: v } }))}
            />
            <ShelfList
              title="Open threads"
              empty="No open threads."
              rows={p.threads.map((t) => ({ key: `thread:${t.id}`, name: t.name, sub: t.status }))}
              nextLabel="Bring back"
              shelf={after.shelf}
              onPick={(k, v) => setAfter((a) => ({ ...a, shelf: { ...a.shelf, [k]: v } }))}
            />
            <div className="flex flex-wrap items-center gap-2">
              <button type="button" className={button} disabled={busy === "finish"} onClick={finish}>
                {busy === "finish" ? "Finishing…" : "Finish"}
              </button>
              <span className="text-sm text-muted">Saves who showed up, sends your picks to next session&apos;s prep.</span>
            </div>
          </>
        )}

        {note && (
          <p role="status" className="rounded-md bg-surface-2 p-3 text-sm">
            {note}
          </p>
        )}

        <div className="flex justify-between gap-2 border-t border-border pt-4">
          {at > 0 ? (
            <button type="button" className={buttonQuiet} onClick={() => go(STEPS[at - 1].key)}>
              Back
            </button>
          ) : (
            <span />
          )}
          {at < STEPS.length - 1 && (
            <button type="button" className={button} onClick={() => go(STEPS[at + 1].key)}>
              {after.step === "transcript" && !transcript.trim() ? "Skip, no transcript" : `Next: ${STEPS[at + 1].short}`}
            </button>
          )}
        </div>
      </section>
    </div>
  );
}

function UpdateCard({ u, n, total, busy, onAnswer }: { u: Update; n: number; total: number; busy: boolean; onAnswer: (v: Verdict) => void }) {
  const d = describe(u);
  return (
    <article aria-label={`World update ${n} of ${total}`} className="flex flex-col gap-3 rounded-lg border border-accent/60 bg-surface p-4">
      <span className="flex items-center justify-between gap-2">
        <span className="eyebrow text-accent">{d.label}</span>
        <span className="flex items-center gap-2 text-xs text-muted tabular-nums">
          <Dots n={n} total={total} />
          {n} of {total}
        </span>
      </span>
      <h3 className="text-lg font-semibold">{d.title}</h3>
      <p className="text-sm">{d.detail}</p>
      <div className="flex flex-wrap gap-2">
        <button type="button" className={button} disabled={busy} onClick={() => onAnswer("accepted")}>
          {d.accept}
        </button>
        <button type="button" className={buttonQuiet} disabled={busy} onClick={() => onAnswer("skipped")}>
          {u.kind === "improvised" ? "Drop it" : "Skip"}
        </button>
      </div>
    </article>
  );
}

/**
 * "New in the world" (usage test pick A, Dec 10): names from tonight the wiki doesn't have yet.
 * One tap adds each as a DM-only entry with tonight's line as its summary.
 */
function NewInWorld({
  rows,
  verdicts,
  made,
  worldId,
  busy,
  onAnswer,
}: {
  rows: Extract<Update, { kind: "new_entry" }>[];
  verdicts: Record<string, Verdict>;
  made: Record<string, string>;
  worldId: string;
  busy: string | null;
  onAnswer: (u: Update, v: Verdict) => void;
}) {
  const open = rows.filter((u) => !verdicts[u.key]).length;
  return (
    <section aria-labelledby="new-in-world" className="flex flex-col gap-2 rounded-lg border border-border bg-surface p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 id="new-in-world" className="font-semibold">
          New in the world
        </h3>
        <span className="text-xs text-muted">{open ? `${open} not in your wiki yet` : "All answered"}</span>
      </div>
      <p className="-mt-1 text-sm text-muted">Named tonight and not in your wiki. Add makes a DM-only page you can fill in later.</p>
      <ul className="flex flex-col divide-y divide-border">
        {rows.map((u) => {
          const v = verdicts[u.key];
          const kind = NEW_ENTRY_TYPES.find((t) => t.key === u.type)?.label ?? "Entry";
          return (
            <li key={u.key} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2">
              <span className="min-w-0 flex-1">
                <span className="font-medium">{u.name}</span>
                <span className="text-sm text-muted"> · {kind}</span>
                {u.summary && <span className="block text-sm text-muted">{u.summary}</span>}
              </span>
              {v === "accepted" ? (
                made[u.key] ? (
                  <a href={`/w/${worldId}/lore/${made[u.key]}`} className="text-sm font-medium text-accent hover:underline">
                    Added · open
                  </a>
                ) : (
                  <span className="text-sm font-medium text-accent">Added</span>
                )
              ) : v === "skipped" ? (
                <span className="text-sm text-muted">Skipped</span>
              ) : (
                <span className="flex gap-2">
                  <button type="button" className={button} disabled={busy === u.key} aria-label={`Add ${u.name}`} onClick={() => onAnswer(u, "accepted")}>
                    {busy === u.key ? "Adding…" : "Add"}
                  </button>
                  <button type="button" className={buttonQuiet} disabled={busy === u.key} aria-label={`Skip ${u.name}`} onClick={() => onAnswer(u, "skipped")}>
                    Skip
                  </button>
                </span>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** Progress dots for the update cards: done filled, current ringed (review #452). */
function Dots({ n, total }: { n: number; total: number }) {
  if (total < 2 || total > 24) return null;
  return (
    <span aria-hidden className="flex flex-wrap items-center gap-1" data-testid="update-dots">
      {Array.from({ length: total }, (_, i) => (
        <span
          key={i}
          className={`size-2 rounded-full ${i < n - 1 ? "bg-accent" : i === n - 1 ? "bg-accent/30 ring-2 ring-accent" : "bg-border"}`}
        />
      ))}
    </span>
  );
}

function ShelfList({
  title,
  empty,
  rows,
  nextLabel,
  shelf,
  onPick,
}: {
  title: string;
  empty: string;
  rows: { key: string; name: string; sub: string }[];
  nextLabel: string;
  shelf: Record<string, ShelfChoice>;
  onPick: (key: string, v: ShelfChoice) => void;
}) {
  return (
    <div className={box}>
      <h3 className="font-semibold">{title}</h3>
      {rows.length === 0 ? (
        <p className="text-sm text-muted">{empty}</p>
      ) : (
        <ul className="flex flex-col divide-y divide-border">
          {rows.map((r) => (
            <li key={r.key} className="flex flex-wrap items-center gap-2 py-2 first:pt-0 last:pb-0">
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="font-medium">{r.name}</span>
                {r.sub && <span className="text-xs text-muted">{r.sub}</span>}
              </span>
              <span role="radiogroup" aria-label={r.name} className="flex gap-1">
                {(
                  [
                    ["next", nextLabel],
                    ["shelf", "Leave on shelf"],
                  ] as const
                ).map(([v, l]) => (
                  <button
                    key={v}
                    type="button"
                    role="radio"
                    aria-checked={shelf[r.key] === v}
                    onClick={() => onPick(r.key, v)}
                    className={`min-h-9 rounded-full border px-3 text-sm ${shelf[r.key] === v ? "border-accent bg-accent-soft font-semibold" : "border-border text-muted hover:text-text"}`}
                  >
                    {l}
                  </button>
                ))}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
