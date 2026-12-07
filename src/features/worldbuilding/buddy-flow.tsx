"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useState, useTransition } from "react";
import { button, buttonQuiet, input, select, textarea } from "@/components/ui/styles";
import { loreTypeGroups, typeDef } from "@/features/lore/registry";
import { BUDDY_TYPES, canonCheck, roughSort, RULE_TOPICS, ruleTopic, type CanonReport, type Draft, type IndexRow, type RuleRow } from "./buddy";
import { buddyCanon, buddyIdeas, buddySort, type CanonAi } from "./buddy-ai";
import { saveBuddyEntries } from "./buddy-actions";
import { FREE_WRITE_KEY } from "./buddy-start";

export type BuddyStartParams = { type?: string; prompt?: string; about?: string; mode?: "type" | "write" };

type Item = Draft & {
  key: string;
  keep: boolean;
  visibility: "dm" | "party";
  links: Set<string>;
  /** Rule hints the DM ticked: index → topic. */
  rules: Record<number, string>;
  sameAs?: string;
};

type Props = {
  worldId: string;
  /** /w/<id>/build, or the preview's base. */
  base: string;
  worldBase: string;
  index: IndexRow[];
  rules: RuleRow[];
  start: BuddyStartParams;
  ai: { ready: boolean; why?: string };
  /** Dev preview: no database; AI answers with sample options. */
  preview?: boolean;
};

const STEPS = ["Idea", "Canon check"];
const mk = (d: Draft, i: number): Item => ({ ...d, key: `${Date.now()}-${i}`, keep: true, visibility: "dm", links: new Set(), rules: {} });

/** Worldbuild buddy: an idea (own words, 3 AI options, or sorted free writing) → canon check → links → save. */
export function BuddyFlow({ worldId, base, worldBase, index, rules, start, ai, preview = false }: Props) {
  const router = useRouter();
  const about = start.about ? index.find((e) => e.id === start.about) : undefined;
  const [mode, setMode] = useState<"type" | "write">(start.mode ?? "type");
  const [step, setStep] = useState(0);
  const [type, setType] = useState(start.type && BUDDY_TYPES.some((t) => t.key === start.type) ? start.type : about?.type ?? "npc");
  const [prompt, setPrompt] = useState(start.prompt ?? "");
  const [own, setOwn] = useState<Draft>({ type, name: "", summary: "", details: "", secret: "" });
  const [options, setOptions] = useState<Draft[]>([]);
  const [free, setFree] = useState("");
  const [items, setItems] = useState<Item[]>([]);
  const [aiChecks, setAiChecks] = useState<Record<string, CanonAi | "loading">>({});
  const [error, setError] = useState("");
  const [saved, setSaved] = useState<{ id: string; name: string }[] | null>(null);
  const [savedRules, setSavedRules] = useState(0);
  const [pending, run] = useTransition();

  useEffect(() => {
    if (start.mode !== "write") return;
    try {
      const t = sessionStorage.getItem(FREE_WRITE_KEY);
      if (t) {
        sessionStorage.removeItem(FREE_WRITE_KEY);
        // Restores text written on the start screen once, after the page has rendered.
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setFree(t);
      }
    } catch {}
  }, [start.mode]);

  const groups = loreTypeGroups(BUDDY_TYPES);

  const askOptions = () =>
    run(async () => {
      setError("");
      if (preview) return setOptions(sampleOptions(type));
      const r = await buddyIdeas({ worldId, type, prompt, about: about?.id });
      if (!r.ok) return setError(r.error);
      setOptions(r.options);
    });

  const sortWriting = () =>
    run(async () => {
      setError("");
      let drafts: Draft[];
      if (ai.ready && !preview) {
        const r = await buddySort({ worldId, text: free });
        if (!r.ok) return setError(r.error);
        drafts = r.entries;
      } else drafts = roughSort(free);
      if (!drafts.length) return setError("Nothing to sort yet. Separate ideas with a blank line.");
      toCheck(drafts);
    });

  /** Run the free canon check at once, and the AI rule check in the background. */
  function toCheck(drafts: Draft[]) {
    const list = drafts.map(mk);
    for (const it of list) {
      const rep = canonCheck(it, index, rules);
      it.links = new Set(rep.links.map((l) => l.id));
      if (about && !rep.dups.some((d) => d.id === about.id)) it.links.add(about.id);
    }
    setItems(list);
    setAiChecks({});
    setSaved(null);
    setStep(1);
    for (const it of list) aiCheck(it);
  }

  /** The AI rule check for one idea, in the background. Runs again after an edit. */
  function aiCheck(it: Draft & { key: string }) {
    if (!ai.ready || preview) return;
    setAiChecks((a) => ({ ...a, [it.key]: "loading" }));
    void buddyCanon({ worldId, draft: { type: it.type, name: it.name, summary: it.summary, details: it.details ?? "", secret: it.secret ?? "" } }).then((r) => setAiChecks((a) => ({ ...a, [it.key]: r })));
  }

  const patch = (key: string, p: Partial<Item>) => setItems((xs) => xs.map((x) => (x.key === key ? { ...x, ...p } : x)));

  const save = () =>
    run(async () => {
      setError("");
      const keep = items.filter((i) => i.keep && !i.sameAs && i.name.trim());
      if (!keep.length) return setError("Nothing left to save.");
      const hintsOf = (i: Item) => {
        const rep = canonCheck(i, index, rules);
        const ai = aiChecks[i.key];
        const all = [...(rep?.hints ?? []).map((h) => h.text), ...(ai && ai !== "loading" && ai.ok ? ai.newRules.map((r) => r.rule) : [])];
        return Object.entries(i.rules).map(([n, topic]) => ({ topic, text: all[Number(n)] })).filter((r) => r.text);
      };
      if (preview) {
        setSaved(keep.map((k, n) => ({ id: `preview-${n}`, name: k.name })));
        setSavedRules(keep.reduce((s, k) => s + hintsOf(k).length, 0));
        return;
      }
      const r = await saveBuddyEntries({
        worldId,
        entries: keep.map((i) => ({ type: i.type, name: i.name.trim(), summary: i.summary, details: i.details ?? "", secret: i.secret ?? "", visibility: i.visibility, links: [...i.links], rules: hintsOf(i) as { topic: "magic"; text: string }[] })),
      });
      if (!r.ok) return setError(r.error);
      setSaved(r.saved);
      setSavedRules(r.rules);
      router.refresh();
    });

  const restart = () => {
    setStep(0);
    setItems([]);
    setOptions([]);
    setOwn({ type, name: "", summary: "", details: "", secret: "" });
    setFree("");
    setSaved(null);
  };

  return (
    <section className="flex flex-col rounded-xl border border-border bg-surface" aria-label="Worldbuild buddy">
      <div className="flex items-center gap-3 border-b border-border px-4 py-3">
        <ol className="flex min-w-0 flex-1 items-center gap-1.5" aria-label="Steps">
          {STEPS.map((s, i) => (
            <li key={s} aria-current={i === step ? "step" : undefined} className={`flex items-center gap-1.5 text-xs font-semibold ${i === step ? "text-text" : "text-muted"}`}>
              {i > 0 && <span aria-hidden className="h-px w-3 bg-border" />}
              <button type="button" disabled={i > step || !!saved} onClick={() => setStep(i)} className="flex items-center gap-1.5 disabled:cursor-default">
                <span aria-hidden className={`grid size-6 place-items-center rounded-full text-[11px] ${i === step ? "bg-accent text-accent-text" : i < step ? "bg-accent-soft text-accent" : "bg-surface-2"}`}>
                  {i + 1}
                </span>
                {s}
              </button>
            </li>
          ))}
        </ol>
        <Link href={base} className="min-h-9 shrink-0 rounded-md px-2.5 py-2 text-sm text-muted hover:bg-surface-2 hover:text-text">
          Cancel
        </Link>
      </div>

      <div className="flex min-h-[22rem] flex-col gap-5 px-4 py-5 sm:px-6">
        {error && (
          <p role="alert" className="rounded-md border border-bad/40 bg-bad/10 px-3 py-2 text-sm">
            {error}
          </p>
        )}

        {saved && (
          <div role="status" className="flex flex-col gap-3">
            <h1 className="text-xl font-semibold tracking-tight">
              Saved {saved.length === 1 ? saved[0].name : `${saved.length} entries`}
              {savedRules ? ` and ${savedRules} world ${savedRules === 1 ? "rule" : "rules"}` : ""}
            </h1>
            <ul className="flex flex-col gap-1">
              {saved.map((s) => (
                <li key={s.id}>
                  {preview ? <span className="font-medium">{s.name}</span> : <Link href={`${worldBase}/lore/${s.id}`} className="font-medium text-accent underline">{s.name}</Link>}
                </li>
              ))}
            </ul>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={restart} className={button}>
                Another idea
              </button>
              <Link href={base} className={buttonQuiet}>
                Back to Worldbuilding
              </Link>
            </div>
          </div>
        )}

        {!saved && step === 0 && (
          <>
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">{about ? `More about ${about.name}` : mode === "write" ? "Free write" : "New idea"}</h1>
              {!about && (
                <div role="group" aria-label="How to start" className="inline-flex self-start rounded-lg border border-border p-0.5">
                  {(["type", "write"] as const).map((m) => (
                    <button key={m} type="button" aria-pressed={mode === m} onClick={() => setMode(m)} className={`min-h-9 rounded-md px-3 text-sm font-medium ${mode === m ? "bg-accent-soft text-text" : "text-muted hover:text-text"}`}>
                      {m === "type" ? "One entry" : "Free write"}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {mode === "write" ? (
              <div className="flex flex-col gap-3">
                <label className="flex flex-col gap-1 text-sm font-medium" htmlFor="buddy-free">
                  Write anything. Leave a blank line between ideas.
                </label>
                <textarea id="buddy-free" rows={10} value={free} onChange={(e) => setFree(e.target.value)} className={textarea} placeholder={"Captain Ilse Merrow: smuggler queen of Gullstone. Secretly pays the Lantern priests for safe nights.\n\nThe Salt Stair: steps cut into the cliff below Brinehold. Only Marchfolk know where they start."} />
                <div className="flex flex-wrap items-center gap-3">
                  <button type="button" onClick={sortWriting} disabled={pending || free.trim().length < 3} className={button}>
                    {pending ? "Sorting…" : "Sort into entries"}
                  </button>
                  <span className="text-sm text-muted">{ai.ready && !preview ? "AI splits it into entries; you check each one." : "Sorted by paragraph, with a guessed type for each. You can change them next."}</span>
                </div>
              </div>
            ) : (
              <>
                <div className="grid gap-3 sm:grid-cols-[14rem_1fr]">
                  <TypeSelect value={type} onChange={(t) => { setType(t); setOwn((o) => ({ ...o, type: t })); setOptions([]); }} groups={groups} disabled={!!about} />
                  <label className="flex flex-col gap-1 text-xs font-medium text-muted">
                    What are you after? (optional)
                    <input value={prompt} onChange={(e) => setPrompt(e.target.value)} className={input} placeholder="A rival for the governor, tied to the wrecks" />
                  </label>
                </div>

                <div className="flex flex-col gap-3 rounded-lg border border-border bg-surface-2/40 p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="font-semibold">3 options that fit your world</h2>
                    {ai.ready || preview ? (
                      <button type="button" onClick={askOptions} disabled={pending} className={buttonQuiet}>
                        {pending ? "Thinking…" : options.length ? "3 more" : "Give me 3 options"}
                      </button>
                    ) : (
                      <span className="text-sm text-muted">
                        {ai.why ?? "AI is off."}{" "}
                        <Link href="/ai" className="text-accent underline">AI settings</Link>
                      </span>
                    )}
                  </div>
                  {options.length > 0 && (
                    <ul className="grid gap-2 lg:grid-cols-3" aria-label="Options">
                      {options.map((o, i) => (
                        <li key={`${o.name}-${i}`} className="flex flex-col gap-2 rounded-md border border-border bg-surface p-3">
                          <span className="font-semibold">{o.name}</span>
                          <span className="text-sm">{o.summary}</span>
                          {o.details && <span className="line-clamp-4 text-sm text-muted">{o.details}</span>}
                          <button type="button" onClick={() => toCheck([{ ...o, type }])} className={`${button} mt-auto self-start`} aria-label={`Use ${o.name}`}>
                            Use this
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                <div className="flex flex-col gap-3">
                  <h2 className="font-semibold">Or write your own</h2>
                  <DraftFields d={own} onChange={(p) => setOwn((o) => ({ ...o, ...p }))} />
                  <button type="button" disabled={!own.name.trim()} onClick={() => toCheck([{ ...own, type }])} className={`${button} self-start`}>
                    Check canon
                  </button>
                </div>
              </>
            )}
          </>
        )}

        {!saved && step === 1 && (
          <>
            <div className="flex flex-col gap-1">
              <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">Canon check</h1>
              <p className="text-sm text-muted">Near-duplicates and world-rule breaks first, then links, then who knows it.</p>
            </div>
            <ul className="flex flex-col gap-4" aria-label="Ideas to check">
              {items.map((it) => (
                <CheckCard key={it.key} it={it} rep={canonCheck(it, index, rules)} recheck={() => aiCheck(it)} aiCheck={aiChecks[it.key]} aiOn={ai.ready && !preview} worldBase={worldBase} rulesHref={`${base}/rules`} groups={groups} patch={(p) => patch(it.key, p)} index={index} many={items.length > 1} />
              ))}
            </ul>
            <div className="flex flex-wrap items-center gap-3 border-t border-border pt-4">
              <button type="button" onClick={save} disabled={pending} className={button}>
                {pending ? "Saving…" : items.filter((i) => i.keep && !i.sameAs).length > 1 ? `Save ${items.filter((i) => i.keep && !i.sameAs).length} entries` : "Save"}
              </button>
              <button type="button" onClick={() => setStep(0)} className={buttonQuiet}>
                Back
              </button>
            </div>
          </>
        )}
      </div>
    </section>
  );
}

function TypeSelect({ value, onChange, groups, disabled }: { value: string; onChange: (v: string) => void; groups: ReturnType<typeof loreTypeGroups>; disabled?: boolean }) {
  const id = useId();
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="text-xs font-medium text-muted">
        Type
      </label>
      <select id={id} value={value} disabled={disabled} onChange={(e) => onChange(e.target.value)} className={select}>
        {groups.map((g) => (
          <optgroup key={g.label} label={g.label}>
            {g.types.map((t) => (
              <option key={t.key} value={t.key}>
                {t.label}
              </option>
            ))}
          </optgroup>
        ))}
      </select>
    </div>
  );
}

function DraftFields({ d, onChange }: { d: Draft; onChange: (p: Partial<Draft>) => void }) {
  const def = typeDef(d.type);
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <label className="flex flex-col gap-1 text-xs font-medium text-muted">
        Name
        <input value={d.name} onChange={(e) => onChange({ name: e.target.value })} className={input} />
      </label>
      <label className="flex flex-col gap-1 text-xs font-medium text-muted">
        In one line
        <input value={d.summary} onChange={(e) => onChange({ summary: e.target.value })} className={input} placeholder={def.summaryHint} />
      </label>
      <label className="flex flex-col gap-1 text-xs font-medium text-muted sm:col-span-2">
        Details
        <textarea rows={3} value={d.details ?? ""} onChange={(e) => onChange({ details: e.target.value })} className={textarea} />
      </label>
      <label className="flex flex-col gap-1 text-xs font-medium text-muted sm:col-span-2">
        Secret (DM only)
        <textarea rows={2} value={d.secret ?? ""} onChange={(e) => onChange({ secret: e.target.value })} className={textarea} />
      </label>
    </div>
  );
}

function CheckCard({ it, rep, recheck, aiCheck, aiOn, worldBase, rulesHref, groups, patch, index, many }: {
  it: Item;
  rep?: CanonReport;
  recheck: () => void;
  aiCheck?: CanonAi | "loading";
  aiOn: boolean;
  worldBase: string;
  rulesHref: string;
  groups: ReturnType<typeof loreTypeGroups>;
  patch: (p: Partial<Item>) => void;
  index: IndexRow[];
  many: boolean;
}) {
  const [edit, setEdit] = useState(false);
  const [topicPick, setTopicPick] = useState<Record<number, string>>({});
  const off = !it.keep || !!it.sameAs;
  const aiDone = aiCheck && aiCheck !== "loading" ? aiCheck : undefined;
  const hints = [...(rep?.hints ?? []).map((h) => ({ text: h.text, topic: h.topic as string })), ...(aiDone?.ok ? aiDone.newRules.map((r) => ({ text: r.rule, topic: r.topic })) : [])];
  const linkRows = [...new Map([...(rep?.links ?? []), ...index.filter((e) => it.links.has(e.id))].map((e) => [e.id, e])).values()];
  const toggleLink = (id: string) => {
    const next = new Set(it.links);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    patch({ links: next });
  };
  return (
    <li className={`flex flex-col gap-4 rounded-lg border p-4 ${off ? "border-border opacity-70" : "border-border bg-surface"}`} aria-label={it.name || "Untitled idea"}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col">
          <span className="text-xs font-semibold text-muted uppercase">{typeDef(it.type).label}</span>
          <span className="text-lg font-semibold">{it.name || "Untitled"}</span>
          {it.summary && <span className="text-sm">{it.summary}</span>}
        </div>
        <div className="flex gap-2">
          <button type="button" onClick={() => { if (edit) recheck(); setEdit((v) => !v); }} className={buttonQuiet}>
            {edit ? "Done" : "Edit"}
          </button>
          {many && (
            <button type="button" onClick={() => patch({ keep: !it.keep })} className={buttonQuiet}>
              {it.keep ? "Skip" : "Keep"}
            </button>
          )}
        </div>
      </div>
      {edit && (
        <div className="flex flex-col gap-3 rounded-md border border-border p-3">
          <TypeSelect value={it.type} onChange={(t) => patch({ type: t })} groups={groups} />
          <DraftFields d={it} onChange={(p) => patch(p)} />
        </div>
      )}

      {!off || it.sameAs ? (
        <>
          <Part n={1} title="Duplicates and rules">
            {rep?.dups.length ? (
              <ul className="flex flex-col gap-2" aria-label="Possible duplicates">
                {rep.dups.map((d) => (
                  <li key={d.id} className="flex flex-col gap-2 rounded-md border border-warn/50 bg-warn/10 px-3 py-2 sm:flex-row sm:items-center sm:justify-between">
                    <span className="text-sm">
                      <span className="font-semibold">Possible duplicate:</span>{" "}
                      <Link href={`${worldBase}/lore/${d.id}`} className="underline">{d.name}</Link> ({typeDef(d.type).label}, {d.why.toLowerCase()})
                    </span>
                    {it.sameAs === d.id ? (
                      <span className="flex items-center gap-2 text-sm">
                        Same thing, not saved.
                        <button type="button" onClick={() => patch({ sameAs: undefined })} className="text-accent underline">Undo</button>
                      </span>
                    ) : (
                      <span className="flex gap-2">
                        <button type="button" onClick={() => patch({ sameAs: d.id })} className={buttonQuiet}>Same thing</button>
                        <button type="button" onClick={() => patch({ sameAs: undefined })} className={buttonQuiet} aria-pressed={!it.sameAs}>Different</button>
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm">No near-duplicates among {index.length} entries.</p>
            )}
            {aiOn ? (
              aiCheck === "loading" ? (
                <p className="text-sm text-muted" role="status">Checking world rules and established facts…</p>
              ) : aiDone && !aiDone.ok ? (
                <p className="text-sm text-muted">Rule check didn’t run: {aiDone.error}</p>
              ) : aiDone?.ok && aiDone.breaks.length ? (
                <ul className="flex flex-col gap-2" aria-label="Rule breaks">
                  {aiDone.breaks.map((b, i) => (
                    <li key={i} className="rounded-md border border-bad/40 bg-bad/10 px-3 py-2 text-sm">
                      <span className="font-semibold">Breaks:</span> {b.rule}. {b.why} <span className="text-muted">Fix: {b.fix}</span>
                    </li>
                  ))}
                </ul>
              ) : aiDone?.ok ? (
                <p className="text-sm">Fits your world rules and established facts.</p>
              ) : null
            ) : rep?.rules.length ? (
              <div className="flex flex-col gap-1 text-sm">
                <span>Rules it touches. Check it doesn’t break them:</span>
                <ul className="list-disc pl-5">
                  {rep.rules.map((r) => (
                    <li key={r.id}><span className="text-muted">{ruleTopic(r.fields.topic)?.label}:</span> {r.summary || r.name}</li>
                  ))}
                </ul>
              </div>
            ) : (
              <p className="text-sm text-muted">
                No world rules it touches. <Link href={rulesHref} className="text-accent underline">World rules</Link>
              </p>
            )}
            {hints.length > 0 && (
              <ul className="flex flex-col gap-2" aria-label="New world rules">
                {hints.map((h, n) => (
                  <li key={n} className="flex flex-col gap-2 rounded-md border border-accent/40 bg-accent-soft px-3 py-2 text-sm sm:flex-row sm:items-center sm:justify-between">
                    <span>
                      <span className="font-semibold">Make this a world rule?</span> “{h.text}”
                    </span>
                    <span className="flex shrink-0 items-center gap-2">
                      <select aria-label="Topic" value={it.rules[n] ?? topicPick[n] ?? h.topic} onChange={(e) => {
                        setTopicPick((t) => ({ ...t, [n]: e.target.value }));
                        if (it.rules[n] !== undefined) patch({ rules: { ...it.rules, [n]: e.target.value } });
                      }} className={`${select} w-36`}>
                        {RULE_TOPICS.map((t) => <option key={t.key} value={t.key}>{t.label}</option>)}
                      </select>
                      <label className="inline-flex min-h-9 items-center gap-1.5">
                        <input type="checkbox" checked={it.rules[n] !== undefined} onChange={(e) => {
                          const next = { ...it.rules };
                          if (e.target.checked) next[n] = topicPick[n] ?? h.topic;
                          else delete next[n];
                          patch({ rules: next });
                        }} />
                        Yes
                      </label>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Part>

          {!it.sameAs && (
            <>
              <Part n={2} title="Links">
                {linkRows.length ? (
                  <ul className="flex flex-wrap gap-x-4 gap-y-1" aria-label="Suggested links">
                    {linkRows.map((l) => (
                      <li key={l.id}>
                        <label className="inline-flex min-h-9 items-center gap-1.5 text-sm">
                          <input type="checkbox" checked={it.links.has(l.id)} onChange={() => toggleLink(l.id)} />
                          {l.name} <span className="text-muted">({typeDef(l.type).label})</span>
                        </label>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-sm text-muted">It doesn’t name anything in your world yet. Add links later with @ in its notes.</p>
                )}
              </Part>
              <Part n={3} title="Who knows it?">
                <div role="radiogroup" aria-label={`Who knows ${it.name}`} className="inline-flex self-start rounded-lg border border-border p-0.5">
                  {(["dm", "party"] as const).map((v) => (
                    <button key={v} type="button" role="radio" aria-checked={it.visibility === v} onClick={() => patch({ visibility: v })} className={`min-h-9 rounded-md px-3 text-sm font-medium ${it.visibility === v ? "bg-accent-soft text-text" : "text-muted hover:text-text"}`}>
                      {v === "dm" ? "Secret (DM only)" : "Players know this"}
                    </button>
                  ))}
                </div>
              </Part>
            </>
          )}
        </>
      ) : null}
    </li>
  );
}

function Part({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-2">
      <h3 className="flex items-center gap-2 text-sm font-semibold">
        <span aria-hidden className="grid size-5 place-items-center rounded-full bg-surface-2 text-[11px]">{n}</span>
        {title}
      </h3>
      {children}
    </div>
  );
}

/** Dev preview only: options in the Saltmarch's voice so the screen can be clicked without AI. */
function sampleOptions(type: string): Draft[] {
  const label = typeDef(type).label.toLowerCase();
  return [
    { type, name: "Hesk Coldwater", summary: `A Marchfolk ${label} who swears the Lanternrock lamp went out by itself.`, details: "Keeps a blue thread for Velura on every finger. Never whistles. Owes the governor three lantern marks.", secret: "Hesk put the lamp out. Someone paid in memories, not coin." },
    { type, name: "The Salt Stair", summary: `A ${label} tied to the cliffs below Brinehold.`, details: "Steps cut into black rock, slick with spray. Only Marchfolk know where they start.", secret: "The bottom step is under water, and it keeps going down to the Drowned Deep." },
    { type, name: "Odette Talloway", summary: `A ${label} who collects things the sea gives back.`, details: "Runs a salvage stall on Saltday. Breaks the governor's salvage law every week.", secret: "" },
  ];
}
