"use client";

import Link from "next/link";
import { useEffect, useRef, useState, useTransition } from "react";
import { QuillIcon } from "@/features/create/rollers";
import { button, buttonQuiet, input, label, textarea } from "@/components/ui/styles";
import { typeDef } from "@/features/lore/registry";
import type { SetupSuggestInput, SetupSuggestResult } from "@/features/ai/setup-suggest";
import { parseTown, splitOption, type SetupKind } from "@/features/ai/setup-suggest-kinds";
import { AiOption } from "@/features/ai/field-ai";
import type { SetupResult } from "./actions";
import { randomName, randomPitch } from "./random";
import { AGENDA, createsFor, emptyDraft, LATER, lines, PITCH_EXAMPLES, progress, readDraft, STEPS, type SetupDraft, type StepKey } from "./wizard";
import { linkStep } from "@/lib/step-link";
import { StepListener } from "@/lib/step-listener";

export type SetupApi = {
  applySetupStep: (input: { worldId: string; campaignId: string; step: string; draft: unknown }) => Promise<SetupResult>;
  /** AI options for the pitch and the name; without it the AI button hides. */
  suggest?: (input: SetupSuggestInput) => Promise<SetupSuggestResult>;
};

type Saved = Partial<Record<StepKey, SetupResult | "skipped">>;
type Stored = { draft: SetupDraft; saved: Saved; at: number };

/** The step named in the URL's #step=<key> or ?step=<key>, or -1. */
function hashStep(): number {
  const key = linkStep(window.location);
  return key ? STEPS.findIndex((s) => s.key === key) : -1;
}

function load(key: string): Stored | null {
  try {
    const raw = JSON.parse(localStorage.getItem(key) ?? "null");
    if (!raw || typeof raw !== "object") return null;
    return { draft: readDraft(raw.draft), saved: raw.saved && typeof raw.saved === "object" ? raw.saved : {}, at: Number(raw.at) || 0 };
  } catch {
    return null;
  }
}

/**
 * Spiral campaign setup (F-02.01): eight short steps, each saved on its own, any of them skippable.
 * The draft stays on this device so Carter can stop and pick it up later.
 */
export function SetupWizard({ worldId, campaignId, campaignName, initialPitch = "", api }: { worldId: string; campaignId: string; campaignName: string; initialPitch?: string; api: SetupApi }) {
  const key = `dmtool:setup:${campaignId}`;
  const [draft, setDraft] = useState<SetupDraft>(() => ({ ...emptyDraft(), pitch: initialPitch }));
  const [saved, setSaved] = useState<Saved>({});
  const [at, setAt] = useState(0);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState("");
  const [pending, start] = useTransition();

  // Resume a draft from this device after hydration.
  useEffect(() => {
    const s = load(key);
    /* eslint-disable react-hooks/set-state-in-effect -- one-time restore from localStorage after hydration */
    if (s) {
      setDraft(s.draft);
      setSaved(s.saved);
      setAt(Math.min(s.at, STEPS.length - 1));
    }
    const fromHash = hashStep();
    if (fromHash >= 0) setAt(fromHash);
    setLoaded(true);
    /* eslint-enable react-hooks/set-state-in-effect */
  }, [key]);

  // A link like …/setup#step=town opens that step (review cards link straight to it).
  useEffect(() => {
    const go = () => {
      const i = hashStep();
      if (i >= 0) setAt(i);
    };
    window.addEventListener("hashchange", go);
    return () => window.removeEventListener("hashchange", go);
  }, []);

  useEffect(() => {
    if (!loaded) return;
    try {
      localStorage.setItem(key, JSON.stringify({ draft, saved, at } satisfies Stored));
    } catch {
      /* the draft is a convenience */
    }
  }, [key, draft, saved, at, loaded]);

  const step = STEPS[at];
  const result = saved[step.key];
  const done = result && result !== "skipped" ? result : null;
  const locked = !!done;
  /** AI options for one step, built on everything the wizard holds so far. */
  const ai = (kind: SetupKind) => api.suggest && (() => api.suggest!({ worldId, campaignId, kind, draft: brief(draft) }));
  const prog = progress(Object.keys(saved) as StepKey[]);
  const patch = (p: Partial<SetupDraft>) => setDraft((d) => ({ ...d, ...p }));
  const next = () => setAt((i) => Math.min(i + 1, STEPS.length - 1));

  const save = () => {
    setError("");
    start(async () => {
      try {
        const r = await api.applySetupStep({ worldId, campaignId, step: step.key, draft });
        setSaved((s) => ({ ...s, [step.key]: r }));
        next();
      } catch (e) {
        setError(e instanceof Error ? e.message : "Couldn't save this step");
      }
    });
  };
  const skip = () => {
    setSaved((s) => ({ ...s, [step.key]: s[step.key] ?? "skipped" }));
    next();
  };

  const willCreate = createsFor(step.key, draft);
  const canSave =
    step.key === "pitch" ? !!draft.pitch.trim() : step.key === "name" ? !!draft.name.trim() : step.key === "zero" ? draft.agenda.length > 0 : step.key === "later" ? false : willCreate.length > 0;

  return (
    <div className="flex flex-col gap-4">
      <StepListener
        onStep={(k) => {
          const i = STEPS.findIndex((s) => s.key === k);
          if (i >= 0) setAt(i);
        }}
      />
      <div className="flex flex-col gap-1">
        <p className="text-sm text-muted">Set up {saved.name && saved.name !== "skipped" && draft.name.trim() ? draft.name.trim() : campaignName}</p>
        <h1 className="text-2xl font-semibold tracking-tight">Start small, grow as you play</h1>
        <p className="text-sm text-muted" aria-live="polite">
          {prog.done} of {prog.total} steps done. Every step is optional.
        </p>
        <div className="h-1.5 overflow-hidden rounded-full bg-surface-2" aria-hidden>
          <div className="h-full bg-accent transition-all" style={{ width: `${(prog.done / prog.total) * 100}%` }} />
        </div>
      </div>

      {/* One line when the page is wide enough (all 8 fit on a laptop); scrolls sideways when not (note on #249). */}
      <nav aria-label="Setup steps" className="-mx-4 overflow-x-auto px-4">
        <ol className="flex gap-1">
          {STEPS.map((s, i) => {
            const st = saved[s.key];
            return (
              <li key={s.key} className="shrink-0">
                <button
                  type="button"
                  aria-current={i === at ? "step" : undefined}
                  onClick={() => setAt(i)}
                  className={`min-h-11 whitespace-nowrap rounded-md px-3 text-sm lg:px-2.5 ${i === at ? "bg-accent-soft font-semibold text-text" : "text-muted hover:bg-surface-2"}`}
                >
                  <span className="mr-1 tabular-nums">{st && st !== "skipped" ? "✓" : i + 1}</span>
                  {s.title}
                </button>
              </li>
            );
          })}
        </ol>
      </nav>

      <section aria-labelledby="step-title" className="flex flex-col gap-4 rounded-lg border border-border bg-surface p-4">
        <div>
          <h2 id="step-title" className="text-lg font-semibold">
            {at + 1}. {step.title}
          </h2>
          <p className="text-sm text-muted">{step.hint}</p>
        </div>

        <fieldset disabled={locked || pending} className="flex flex-col gap-4 disabled:opacity-80">
          {step.key === "pitch" && (
            <>
              <label className={label}>
                Campaign pitch
                <textarea className={textarea} rows={2} maxLength={300} value={draft.pitch} onChange={(e) => patch({ pitch: e.target.value })} placeholder={PITCH_EXAMPLES[0]} />
              </label>
              <Helpers
                what="pitch"
                onRandom={() => patch({ pitch: randomPitch() })}
                suggest={api.suggest && (() => api.suggest!({ worldId, campaignId, kind: "pitch", draft: brief(draft) }))}
                onPick={(o) => patch({ pitch: o })}
              />
              <div className="flex flex-col gap-1 text-sm">
                <p className="text-muted">Examples:</p>
                <ul className="flex flex-col gap-1">
                  {PITCH_EXAMPLES.map((ex) => (
                    <li key={ex}>
                      <button type="button" className="text-left text-accent underline" onClick={() => patch({ pitch: ex })}>
                        {ex}
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            </>
          )}

          {step.key === "truths" && (
            <>
              <Helpers what="truth" multi suggest={ai("truth")} onPick={(o) => patch({ truths: [...lines(draft.truths), o.trim()].join("\n") })} />
              <TruthRows value={draft.truths} onChange={(truths) => patch({ truths })} />
              <span className="text-xs text-muted">
                {lines(draft.truths).length} {lines(draft.truths).length === 1 ? "truth" : "truths"}. Each becomes a lore note tagged #truth.
                {lines(draft.truths).length > 7 && " Only the first 7 are saved."}
              </span>
            </>
          )}

          {step.key === "town" && (
            <>
              <Helpers
                what="starting place"
                suggest={ai("town")}
                format={townText}
                onPick={(o) => {
                  const t = parseTown(o);
                  patch({ town: { name: t.name, aspects: t.aspects.join("\n"), npcs: [0, 1, 2].map((i) => t.npcs[i] ?? draft.town.npcs[i] ?? { name: "", note: "" }) } });
                }}
              />
              <label className={label}>
                Name
                <input className={input} value={draft.town.name} onChange={(e) => patch({ town: { ...draft.town, name: e.target.value } })} placeholder="Duskport" />
              </label>
              <label className={label}>
                Three fantastic details, one per line
                <textarea
                  className={textarea}
                  rows={3}
                  value={draft.town.aspects}
                  onChange={(e) => patch({ town: { ...draft.town, aspects: e.target.value } })}
                  placeholder={"Houses on stilts over black water\nBells ring for every drowned sailor\nEveryone smells of tar"}
                />
              </label>
              <fieldset className="flex flex-col gap-4 sm:gap-2">
                <legend className="mb-1 text-sm font-medium">Three people the party will meet</legend>
                {draft.town.npcs.map((n, i) => (
                  <div key={i} className="flex gap-2">
                    <div className="flex flex-1 flex-col gap-2 sm:flex-row">
                    <input
                      aria-label={`Person ${i + 1} name`}
                      className={`${input} sm:w-48`}
                      value={n.name}
                      placeholder={["Ysolde Varn", "Brann Kettle", "Old Pell"][i]}
                      onChange={(e) => patch({ town: { ...draft.town, npcs: draft.town.npcs.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)) } })}
                    />
                    <input
                      aria-label={`Person ${i + 1} role`}
                      className={input}
                      value={n.note}
                      placeholder={["Harbormaster who owes the guild", "Innkeeper who hears everything", "Ferryman who knows the old channels"][i]}
                      onChange={(e) => patch({ town: { ...draft.town, npcs: draft.town.npcs.map((x, j) => (j === i ? { ...x, note: e.target.value } : x)) } })}
                    />
                    </div>
                    <RemoveButton
                      label={`Remove person ${i + 1}`}
                      hidden={!n.name && !n.note}
                      onClick={() => patch({ town: { ...draft.town, npcs: draft.town.npcs.map((x, j) => (j === i ? { name: "", note: "" } : x)) } })}
                    />
                  </div>
                ))}
              </fieldset>
              {(draft.town.name || draft.town.aspects || draft.town.npcs.some((n) => n.name || n.note)) && (
                <button type="button" className={`${buttonQuiet} self-start`} onClick={() => patch({ town: emptyDraft().town })}>
                  Clear starting place
                </button>
              )}
            </>
          )}

          {step.key === "sites" && (
            <>
            <fieldset className="flex flex-col gap-4 sm:gap-2">
              <legend className="sr-only">Adventure sites</legend>
              {draft.sites.map((s, i) => (
                <div key={i} className="flex gap-2">
                  <div className="flex flex-1 flex-col gap-2 sm:flex-row">
                  <input
                    aria-label={`Site ${i + 1} name`}
                    className={`${input} sm:w-48`}
                    value={s.name}
                    placeholder={["The flooded mill", "Gull's Rest lighthouse", "The salt caves"][i]}
                    onChange={(e) => patch({ sites: draft.sites.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)) })}
                  />
                  <input
                    aria-label={`Site ${i + 1} hook`}
                    className={input}
                    value={s.note}
                    placeholder={["Smoke rises from it every night", "The keeper stopped lighting the lamp", "Children hear singing below"][i]}
                    onChange={(e) => patch({ sites: draft.sites.map((x, j) => (j === i ? { ...x, note: e.target.value } : x)) })}
                  />
                  </div>
                  <RemoveButton label={`Remove site ${i + 1}`} hidden={!s.name && !s.note} onClick={() => patch({ sites: draft.sites.map((x, j) => (j === i ? { name: "", note: "" } : x)) })} />
                </div>
              ))}
            </fieldset>
            <Helpers
              what="site"
              multi
              suggest={ai("site")}
              onPick={(o) => {
                const [name, note = ""] = splitOption(o);
                const empty = draft.sites.findIndex((x) => !x.name.trim() && !x.note.trim());
                const slot = empty >= 0 ? empty : draft.sites.length - 1;
                patch({ sites: draft.sites.map((x, j) => (j === slot ? { name, note } : x)) });
              }}
            />
            </>
          )}

          {step.key === "fronts" && (
            <div className="flex flex-col gap-3">
              <Helpers
                what="threat"
                multi
                suggest={ai("threat")}
                onPick={(o) => {
                  const [name, goal = "", doom = ""] = splitOption(o);
                  const front = { name, goal: goal && !/^goal:/i.test(goal) ? `Goal: ${goal}` : goal, doom: doom.charAt(0).toUpperCase() + doom.slice(1) };
                  const empty = draft.fronts.findIndex((x) => !x.name.trim() && !x.goal.trim() && !x.doom.trim());
                  if (empty >= 0) patch({ fronts: draft.fronts.map((x, j) => (j === empty ? front : x)) });
                  else if (draft.fronts.length < 3) patch({ fronts: [...draft.fronts, front] });
                  else patch({ fronts: draft.fronts.map((x, j) => (j === draft.fronts.length - 1 ? front : x)) });
                }}
              />
              {draft.fronts.map((f, i) => {
                const set = (p: Partial<typeof f>) => patch({ fronts: draft.fronts.map((x, j) => (j === i ? { ...x, ...p } : x)) });
                return (
                  <fieldset key={i} className="flex flex-col gap-2 rounded-md border border-border p-3">
                    <legend className="px-1 text-sm font-medium">Threat {i + 1}</legend>
                    {(draft.fronts.length > 1 || f.name || f.goal || f.doom) && (
                      <button
                        type="button"
                        className="-mt-1 self-end text-xs font-medium text-muted hover:text-bad hover:underline min-h-9"
                        aria-label={`Remove threat ${i + 1}`}
                        onClick={() => {
                          const rest = draft.fronts.filter((_, j) => j !== i);
                          patch({ fronts: rest.length ? rest : [{ name: "", goal: "", doom: "" }] });
                        }}
                      >
                        Remove
                      </button>
                    )}
                    <input aria-label={`Threat ${i + 1} name`} className={input} value={f.name} onChange={(e) => set({ name: e.target.value })} placeholder="The Tide Guild" />
                    <input aria-label={`Threat ${i + 1} goal`} className={input} value={f.goal} onChange={(e) => set({ goal: e.target.value })} placeholder="Goal: own the last dry land" />
                    <textarea
                      aria-label={`Threat ${i + 1}: if nobody acts`}
                      className={textarea}
                      rows={2}
                      value={f.doom}
                      onChange={(e) => set({ doom: e.target.value })}
                      placeholder="If nobody acts: they flood the low town and sell the high ground"
                    />
                  </fieldset>
                );
              })}
              {draft.fronts.length < 3 && (
                <button type="button" className={`${buttonQuiet} self-start`} onClick={() => patch({ fronts: [...draft.fronts, { name: "", goal: "", doom: "" }] })}>
                  Add a threat
                </button>
              )}
              <p className="text-xs text-muted">Each becomes a threat on the Story board. &ldquo;If nobody acts&rdquo; stays DM-only.</p>
            </div>
          )}

          {step.key === "name" && (
            <>
              <label className={label}>
                Campaign name
                <input className={input} maxLength={120} value={draft.name} onChange={(e) => patch({ name: e.target.value })} placeholder={campaignName === "Untitled campaign" ? "The Sunken Crown" : campaignName} />
              </label>
              <Helpers
                what="name"
                onRandom={() => patch({ name: randomName(draft.pitch) })}
                suggest={api.suggest && (() => api.suggest!({ worldId, campaignId, kind: "name", draft: brief(draft) }))}
                onPick={(o) => patch({ name: o })}
              />
              {draft.pitch.trim() && <p className="text-sm text-muted">Your pitch: {draft.pitch.trim()}</p>}
            </>
          )}

          {step.key === "zero" && (
            <fieldset className="flex flex-col gap-1">
              <legend className="mb-1 text-sm font-medium">Agenda</legend>
              {AGENDA.map((a) => (
                <label key={a} className="flex min-h-11 items-center gap-3 text-sm">
                  <input
                    type="checkbox"
                    className="size-5 shrink-0"
                    checked={draft.agenda.includes(a)}
                    onChange={(e) => patch({ agenda: e.target.checked ? AGENDA.filter((x) => x === a || draft.agenda.includes(x)) : draft.agenda.filter((x) => x !== a) })}
                  />
                  {a}
                </label>
              ))}
              <p className="text-xs text-muted">Creates the next session, titled &ldquo;Session zero&rdquo;, with this agenda as its prep sheet.</p>
            </fieldset>
          )}

          {step.key === "later" && (
            <ul className="grid gap-2 sm:grid-cols-2">
              {LATER.map((l) => (
                <li key={l.key}>
                  <Link href={`/w/${worldId}/build/${l.key}`} className="flex flex-col rounded-md border border-border p-3 hover:border-accent">
                    <span className="font-medium">{l.label}</span>
                    <span className="text-sm text-muted">{l.hint}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </fieldset>

        {done && <SavedNote step={step.key} result={done} worldId={worldId} campaignId={campaignId} />}
        {error && (
          <p role="alert" className="text-sm text-bad">
            {error}
          </p>
        )}

        <div className="flex flex-wrap items-center gap-2">
          {step.key === "later" ? (
            <Link href={`/w/${worldId}/c/${campaignId}`} className={button}>
              Done, go to the campaign
            </Link>
          ) : locked ? (
            <button type="button" className={button} onClick={next}>
              Next step
            </button>
          ) : (
            <>
              <button type="button" className={button} disabled={!canSave || pending} onClick={save}>
                {pending ? "Saving…" : step.key === "zero" ? "Create session zero" : "Save and continue"}
              </button>
              <button type="button" className={buttonQuiet} disabled={pending} onClick={skip}>
                Skip for now
              </button>
            </>
          )}
          {!locked && willCreate.length > 0 && (
            <span className="text-xs text-muted">
              Creates {willCreate.length} {willCreate.length === 1 ? "entry" : "entries"}
            </span>
          )}
        </div>
      </section>
    </div>
  );
}

function SavedNote({ step, result, worldId, campaignId }: { step: StepKey; result: SetupResult; worldId: string; campaignId: string }) {
  if (step === "pitch") return <p className="text-sm text-good">Saved as the campaign pitch.</p>;
  if (step === "name") return <p className="text-sm text-good">Saved as the campaign name.</p>;
  if (step === "zero" && result.sessionId)
    return (
      <p className="text-sm text-good">
        Session zero is ready.{" "}
        <Link className="underline" href={`/w/${worldId}/c/${campaignId}/s/${result.sessionId}`}>
          Open its prep sheet
        </Link>
      </p>
    );
  return (
    <div className="flex flex-col gap-1 text-sm">
      <p className="text-good">Saved. Edit any of these from its page:</p>
      <ul className="flex flex-wrap gap-x-3 gap-y-1">
        {result.created.map((e) => (
          <li key={e.id}>
            <Link className="text-accent underline" href={`/w/${worldId}/lore/${e.id}`}>
              {e.name}
            </Link>{" "}
            <span className="text-xs text-muted">{typeDef(e.type).label}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}


/** What the AI sees of the draft so far. */
function brief(d: SetupDraft): SetupSuggestInput["draft"] {
  return {
    pitch: d.pitch,
    truths: d.truths.slice(0, 8000),
    town: d.town.name,
    townAspects: d.town.aspects.slice(0, 2000),
    sites: d.sites.map((s) => [s.name.trim(), s.note.trim()].filter(Boolean).join(" — ").slice(0, 300)).filter(Boolean).slice(0, 6),
    threats: d.fronts.map((f) => f.name).slice(0, 3),
  };
}

/** A starting-place option as two lines: the place, then who the party meets. */
function townText(o: string): string {
  const t = parseTown(o);
  const place = [t.name, t.aspects.join("; ")].filter(Boolean).join(" — ");
  return t.npcs.length ? `${place}\nMeets: ${t.npcs.map((n) => (n.note ? `${n.name} (${n.note})` : n.name)).join("; ")}` : place;
}

/** The × that empties or removes one entry (note on #344: undo an extra AI pick). */
function RemoveButton({ label: name, onClick, hidden = false }: { label: string; onClick: () => void; hidden?: boolean }) {
  return (
    <button
      type="button"
      aria-label={name}
      title={name}
      onClick={onClick}
      className={`grid size-11 shrink-0 place-items-center rounded-md text-lg leading-none text-muted hover:bg-surface-2 hover:text-bad sm:size-9 ${hidden ? "invisible" : ""}`}
    >
      <span aria-hidden>×</span>
    </button>
  );
}

/** Truths as one box each, so any of them (an extra AI pick, say) can be removed with ×. Enter adds the next one. */
function TruthRows({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const rows = value === "" ? [""] : value.split(/\r?\n/);
  const box = useRef<(HTMLInputElement | null)[]>([]);
  const [focusAt, setFocusAt] = useState<number | null>(null);
  useEffect(() => {
    if (focusAt === null) return;
    box.current[focusAt]?.focus();
    setFocusAt(null); // eslint-disable-line react-hooks/set-state-in-effect -- one-shot focus after adding a row
  }, [focusAt]);
  const set = (next: string[]) => onChange(next.length === 1 && next[0] === "" ? "" : next.join("\n"));
  const placeholders = ["The sea rises a hand's width every year.", "The Tide Guild owns every dock.", "Magic is rare and feared."];
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-1 text-sm font-medium">Truths everyone knows</legend>
      {rows.map((r, i) => (
        <div key={i} className="flex gap-2">
          <input
            ref={(el) => {
              box.current[i] = el;
            }}
            aria-label={`Truth ${i + 1}`}
            className={input}
            maxLength={300}
            value={r}
            placeholder={placeholders[i] ?? "Another truth"}
            onChange={(e) => set(rows.map((x, j) => (j === i ? e.target.value.replace(/\r?\n/g, " ") : x)))}
            onKeyDown={(e) => {
              if (e.key !== "Enter") return;
              e.preventDefault();
              set([...rows.slice(0, i + 1), "", ...rows.slice(i + 1)]);
              setFocusAt(i + 1);
            }}
          />
          <RemoveButton label={`Remove truth ${i + 1}`} hidden={rows.length === 1 && !r} onClick={() => set(rows.filter((_, j) => j !== i))} />
        </div>
      ))}
      <button
        type="button"
        className={`${buttonQuiet} self-start`}
        onClick={() => {
          set([...rows, ""]);
          setFocusAt(rows.length);
        }}
      >
        Add a truth
      </button>
    </fieldset>
  );
}

/** Random and AI helpers for a text field (note on #232): roll one, or pick one of three. */
function Helpers({
  what,
  onRandom,
  suggest,
  onPick,
  multi = false,
  format,
}: {
  what: string;
  onRandom?: () => void;
  suggest?: () => Promise<SetupSuggestResult>;
  onPick: (o: string) => void;
  /** Steps that add an entry per pick (truths, sites, threats): a picked option leaves the list so it isn't added twice. */
  multi?: boolean;
  /** How an option reads in the list; the raw option is what gets picked. */
  format?: (o: string) => string;
}) {
  const [options, setOptions] = useState<string[]>([]);
  const [error, setError] = useState("");
  const [busy, start] = useTransition();
  const ask = () => {
    if (!suggest) return;
    setError("");
    start(async () => {
      const r = await suggest().catch(() => ({ ok: false as const, error: "Couldn't reach the AI. Try again." }));
      if (r.ok) setOptions(r.options);
      else setError(r.error);
    });
  };
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap gap-2">
        {onRandom && (
          <button type="button" className={buttonQuiet} onClick={onRandom}>
            <span aria-hidden className="mr-1.5">🎲</span>Random {what}
          </button>
        )}
        {suggest && (
          <button type="button" className={buttonQuiet} onClick={ask} disabled={busy} aria-busy={busy}>
            <QuillIcon size={14} className="mr-1.5" />
            {busy ? "Thinking…" : options.length ? "Three more ideas" : "Suggest with AI"}
          </button>
        )}
      </div>
      {error && (
        <p role="alert" className="text-sm text-bad">
          {error}
        </p>
      )}
      {options.length > 0 && (
        <ul aria-label={`Suggested ${what}s`} className="flex flex-col gap-1">
          {options.map((o) => (
            <li key={o}>
              <AiOption
                text={format ? format(o) : o}
                // A formatted option (the town) fills several boxes you can change; plain ones can be edited first (card #426).
                editable={!format}
                useLabel={multi ? "Add this" : "Use this"}
                onPick={(t) => {
                  onPick(format ? o : t);
                  if (multi) setOptions((list) => list.filter((x) => x !== o));
                }}
              />
            </li>
          ))}
        </ul>
      )}
      {multi && options.length > 0 && <p className="text-xs text-muted">Each pick adds one. Took one too many? Press × next to it.</p>}
    </div>
  );
}
