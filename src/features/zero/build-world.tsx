"use client";

import Link from "next/link";
import { useEffect, useState, useTransition, type ReactNode } from "react";
import { button, buttonQuiet, card, input, label, select, textarea } from "@/components/ui/styles";
import { BUILD_MINUTES, BUILD_STEPS, castTargets, castWarnings, KIND_LABEL, pickedConflicts, stepDone, togglePick, type BuildKind, type CastRow } from "./build";
import { listLines } from "./zero";
import { ZeroSuggestPanel, type ZeroAsk, type ZeroSuggest } from "./zero-suggest-panel";
import { FavoritesEntry, ListEntry, withLine } from "./list-entry";
import type { ZeroKind } from "@/features/ai/zero-suggest-kinds";

export type BuildActions = {
  saveBuildFields: (p: { worldId: string; campaignId: string; values: Record<string, string> }) => Promise<unknown>;
  addBuildEntry: (p: { worldId: string; campaignId: string; type: BuildKind; name: string; facts: string; by?: string; linkId?: string }) => Promise<CastRow>;
};

type Props = {
  worldId: string;
  campaignId: string;
  fields: Record<string, string>;
  cast: CastRow[];
  /** Factions already in the world, so a new NPC or faction can tie to them. */
  factions: { id: string; name: string }[];
  players: { id: string; name: string }[];
  actions: BuildActions;
  preview?: boolean;
  /** AI help per step when AI is ready; otherwise `aiWhy` says why it is off. */
  suggest?: ZeroAsk;
  aiWhy?: string;
  /** Told whether every build step has something in it, for the Session zero step list. */
  onDone?: (done: boolean) => void;
};

const KINDS: BuildKind[] = ["faction", "npc", "location"];
const errorText = (e: unknown) => (e instanceof Error ? e.message : "Couldn't save");

/** Session −1/0, guided: six steps that build the world with the players and save real entries. */
export function BuildWorld({ worldId, campaignId, fields: initial, cast: initialCast, factions: worldFactions, players, actions, preview = false, suggest: ask, aiWhy, onDone }: Props) {
  const [fields, setFields] = useState(initial);
  // What's typed in the step boxes, saved or not, so Next can save it and AI help can fill it.
  const [draft, setDraft] = useState<Record<string, string>>(initial);
  const [cast, setCast] = useState(initialCast);
  const [si, setSi] = useState(0);
  const [msg, setMsg] = useState("");
  const [pending, start] = useTransition();
  const step = BUILD_STEPS[si];
  const allDone = BUILD_STEPS.every((b) => stepDone(b.key, fields, cast));
  useEffect(() => onDone?.(allDone), [allDone, onDone]);
  const run = (f: () => Promise<unknown>, ok: string, after?: () => void) => {
    setMsg("");
    start(async () => {
      try {
        await f();
        setMsg(ok);
        after?.();
      } catch (e) {
        setMsg(errorText(e));
      }
    });
  };
  const save = (values: Record<string, string>, ok = "Saved and shared with your players.") => {
    const before = Object.fromEntries(Object.keys(values).map((k) => [k, fields[k] ?? ""]));
    setFields((all) => ({ ...all, ...values }));
    setDraft((all) => ({ ...all, ...values }));
    run(async () => {
      try {
        if (!preview) await actions.saveBuildFields({ worldId, campaignId, values });
      } catch (e) {
        // Put the saved baseline back, so the step shows unsaved changes and Save works again.
        setFields((all) => ({ ...all, ...before }));
        throw e;
      }
    }, ok);
  };
  const go = (i: number) => {
    setSi(i);
    setMsg("");
  };
  const suggest: ZeroSuggest | undefined = ask
    ? (req) => ask({ ...req, fields: { ...fields, ...draft }, cast: cast.map((c) => ({ type: c.type, name: c.name, summary: c.summary })) })
    : undefined;
  const stepValues = Object.fromEntries(step.fields.map((f) => [f.key, draft[f.key] ?? ""]));
  const dirty = step.fields.some((f) => (draft[f.key] ?? "") !== (fields[f.key] ?? ""));
  // Next saves what's typed first, so moving on never loses it (Carter's note #226: no clear Next).
  const next = () => {
    if (dirty) save(stepValues, "Saved.");
    go(si + 1);
  };
  const nextLabel = si < BUILD_STEPS.length - 1 ? `${dirty ? "Save and next" : "Next"}: ${BUILD_STEPS[si + 1].title}` : "";
  const factions = [...new Map([...cast.filter((c) => c.type === "faction"), ...worldFactions].map((f) => [f.id, { id: f.id, name: f.name }])).values()];

  return (
    <section id="build" className="flex scroll-mt-20 flex-col gap-3" aria-labelledby="build-h">
      <div>
        <h2 id="build-h" className="text-lg font-semibold">
          Build the world together
        </h2>
        <p className="text-sm text-muted">
          Session −1/0 in six steps, about {BUILD_MINUTES} minutes. Everything saves as real entries. Players see the genre, features and conflicts in their guide, and the factions, NPCs and places in their lore.
        </p>
      </div>
      <nav aria-label="Build steps" className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
        {BUILD_STEPS.map((s, i) => {
          const done = stepDone(s.key, fields, cast);
          return (
            <button
              key={s.key}
              type="button"
              onClick={() => go(i)}
              aria-current={i === si ? "step" : undefined}
              className={`flex min-h-11 items-center gap-2 rounded-lg border px-3 py-1.5 text-left text-sm ${i === si ? "border-accent bg-accent-soft font-medium" : "border-border bg-surface hover:bg-surface-2"}`}
            >
              <span aria-hidden className={`grid size-6 shrink-0 place-items-center rounded-full text-xs ${done ? "bg-accent text-accent-text" : "border border-border text-muted"}`}>
                {done ? "✓" : i + 1}
              </span>
              <span className="min-w-0">{s.title}</span>
              <span className="sr-only">{done ? " (started)" : ""}</span>
            </button>
          );
        })}
      </nav>

      <div className={`${card} flex flex-col gap-3`} role="region" aria-label={`Step ${si + 1}: ${step.title}`}>
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <p className="eyebrow">
              Step {si + 1} of {BUILD_STEPS.length} · {step.minutes} minutes
            </p>
            <h3 className="text-xl font-semibold tracking-tight">{step.title}</h3>
          </div>
          {nextLabel && (
            <button type="button" onClick={next} disabled={pending} className={buttonQuiet} aria-label={`${nextLabel} (top)`}>
              Next →
            </button>
          )}
        </div>
        <div className="rounded-lg bg-surface-2 px-3 py-2 text-sm">
          <p className="text-xs font-semibold text-muted">How</p>
          <ul className="mt-1 flex list-disc flex-col gap-0.5 pl-4">
            {step.how.map((h) => (
              <li key={h}>{h}</li>
            ))}
          </ul>
          {step.each && (
            <p className="mt-1.5 text-xs">
              <span className="font-semibold">Each player brings:</span> {step.each}. Players can add theirs from the player portal before the session.
            </p>
          )}
        </div>

        {step.key === "features" && fields.genre?.trim() && (
          <p className="rounded-lg border border-border px-3 py-2 text-sm">
            <span className="text-xs font-semibold text-muted">Check each feature against your genre statement: </span>
            {fields.genre}
          </p>
        )}

        {step.fields.length > 0 && (
          <FieldsForm
            step={step}
            values={stepValues}
            players={players.map((p) => p.name)}
            pending={pending}
            dirty={dirty}
            onChange={(k, v) => setDraft((all) => ({ ...all, [k]: v }))}
            onCommit={(k, v) => save({ [k]: v }, "Saved.")}
            onSave={() => save(stepValues)}
            ai={(key) =>
              FIELD_AI[key] && (
                <ZeroSuggestPanel
                  key={`ai-${key}`}
                  kind={FIELD_AI[key]!}
                  fields={{ ...fields, ...draft }}
                  suggest={suggest}
                  why={aiWhy}
                  useLabel={LIST_KEYS.has(key) ? "Add to the list" : "Use this"}
                  onUse={(o) =>
                    LIST_KEYS.has(key)
                      ? save({ [key]: withLine(draft[key], o.text.replace(/\n+/g, " ")) }, "Added.")
                      : setDraft((all) => ({ ...all, [key]: key === "genre_name" ? o.title || o.text : o.text }))
                  }
                />
              )
            }
          />
        )}
        {step.key === "cast" && <CastStep fields={{ ...fields, ...draft }} suggest={suggest} aiWhy={aiWhy} cast={cast} factions={factions} players={players} pending={pending} onAdd={(entry, cleared) => run(async () => {
          const row = preview ? { id: `p-${cast.length}`, type: entry.type, name: entry.name, summary: listLines(entry.facts)[0] ?? "", fields: entry.type === "npc" && entry.linkId ? { member_of: entry.linkId } : entry.type === "faction" && entry.linkId ? { rivals: entry.linkId } : {} } : await actions.addBuildEntry({ worldId, campaignId, ...entry });
          setCast((all) => [...all, row]);
        }, `${KIND_LABEL[entry.type].one} added.`, cleared)} worldId={worldId} />}
        {step.key === "pick" && <PickStep worldId={worldId} campaignId={campaignId} fields={fields} pending={pending} onSave={save} />}

        {msg && (
          <p role="status" className="text-sm text-muted">
            {msg}
          </p>
        )}
        <div className="flex flex-wrap items-center gap-2 border-t border-border pt-3">
          {si > 0 && (
            <button type="button" onClick={() => go(si - 1)} className={buttonQuiet}>
              Back
            </button>
          )}
          {si < BUILD_STEPS.length - 1 && (
            <button type="button" onClick={next} disabled={pending} className={button}>
              {nextLabel} →
            </button>
          )}
        </div>
      </div>
    </section>
  );
}

/** Fields that are lists: one entry box, Add puts the item in the list below and saves it (review #239). */
const LIST_KEYS = new Set(["givens", "features", "conflicts"]);
/** Which fields get AI help, and what kind. Cast picks its kind from the form. */
const FIELD_AI: Record<string, ZeroKind | undefined> = { genre: "genre", genre_name: "name", features: "features", conflicts: "conflicts" };

function FieldsForm({
  step,
  values,
  players,
  pending,
  dirty,
  onChange,
  onCommit,
  onSave,
  ai,
}: {
  step: (typeof BUILD_STEPS)[number];
  values: Record<string, string>;
  players: string[];
  pending: boolean;
  dirty: boolean;
  onChange: (key: string, value: string) => void;
  onCommit: (key: string, value: string) => void;
  onSave: () => void;
  ai: (key: string) => ReactNode;
}) {
  const typed = step.fields.filter((f) => !LIST_KEYS.has(f.key) && f.key !== "genre_favorites");
  return (
    <div className="flex flex-col gap-4">
      {step.fields.map((f) =>
        LIST_KEYS.has(f.key) || f.key === "genre_favorites" ? (
          <section key={f.key} aria-labelledby={`h-${f.key}`} className="flex flex-col gap-2">
            <h4 id={`h-${f.key}`} className="text-sm font-medium">
              {f.label}
            </h4>
            {f.key === "genre_favorites" ? (
              <FavoritesEntry value={values[f.key]} players={players} pending={pending} onChange={(v) => onCommit(f.key, v)} />
            ) : (
              <ListEntry name={f.label} hint={f.hint} value={values[f.key]} pending={pending} onChange={(v) => onCommit(f.key, v)} />
            )}
            {ai(f.key)}
          </section>
        ) : (
          <div key={f.key} className="flex flex-col gap-2">
            <label className={label}>
              {f.label}
              {f.rows > 1 ? (
                <textarea className={textarea} rows={f.rows} maxLength={4000} value={values[f.key]} placeholder={f.hint} onChange={(e) => onChange(f.key, e.target.value)} />
              ) : (
                <input className={input} maxLength={200} value={values[f.key]} placeholder={f.hint} onChange={(e) => onChange(f.key, e.target.value)} />
              )}
            </label>
            {ai(f.key)}
          </div>
        ),
      )}
      {typed.length > 0 && (
        <button type="button" className={`${buttonQuiet} self-start`} disabled={pending || !dirty} onClick={onSave}>
          {dirty ? `Save ${step.title.toLowerCase()}` : "Saved"}
        </button>
      )}
    </div>
  );
}

type NewEntry = { type: BuildKind; name: string; facts: string; by?: string; linkId?: string };

function CastStep({ worldId, fields, suggest, aiWhy, cast, factions, players, pending, onAdd }: { worldId: string; fields: Record<string, string>; suggest?: ZeroSuggest; aiWhy?: string; cast: CastRow[]; factions: { id: string; name: string }[]; players: { id: string; name: string }[]; pending: boolean; onAdd: (e: NewEntry, cleared: () => void) => void }) {
  const [type, setType] = useState<BuildKind>("faction");
  const [name, setName] = useState("");
  const [facts, setFacts] = useState("");
  const [by, setBy] = useState("");
  const [linkId, setLinkId] = useState("");
  const targets = castTargets(players.length);
  const warnings = castWarnings(cast);
  const add = () => {
    // Keep the draft until the save works, so a failed add loses nothing.
    onAdd({ type, name, facts, by: by || undefined, linkId: linkId || undefined }, () => {
      setName("");
      setFacts("");
    });
  };
  return (
    <div className="flex flex-col gap-3">
      <ul aria-label="Made so far" className="grid gap-2 sm:grid-cols-3">
        {KINDS.map((k) => {
          const rows = cast.filter((c) => c.type === k);
          return (
            <li key={k} className="flex flex-col gap-1 rounded-lg border border-border px-3 py-2 text-sm">
              <p className="flex items-baseline justify-between gap-2">
                <span className="font-semibold">{KIND_LABEL[k].many}</span>
                <span className={`text-xs ${rows.length >= targets[k] ? "text-good" : "text-muted"}`}>
                  {rows.length} of {targets[k]}
                </span>
              </p>
              {rows.length === 0 ? (
                <span className="text-xs text-muted">None yet</span>
              ) : (
                <ul className="flex flex-col gap-0.5">
                  {rows.map((r) => (
                    <li key={r.id}>
                      <Link href={`/w/${worldId}/lore/${r.id}`} className="hover:underline">
                        {r.name}
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </li>
          );
        })}
      </ul>
      {warnings.length > 0 && (
        <ul className="flex flex-col gap-0.5 text-xs text-warn">
          {warnings.map((w) => (
            <li key={w}>{w}</li>
          ))}
        </ul>
      )}
      <div className="flex flex-col gap-2 rounded-lg border border-dashed border-border p-3">
        <div role="radiogroup" aria-label="What to add" className="flex flex-wrap gap-1.5">
          {KINDS.map((k) => (
            <button
              key={k}
              type="button"
              role="radio"
              aria-checked={type === k}
              onClick={() => {
                setType(k);
                setLinkId("");
              }}
              className={`min-h-9 rounded-full border px-3 text-sm ${type === k ? "border-accent bg-accent-soft font-medium" : "border-border"}`}
            >
              {KIND_LABEL[k].one}
            </button>
          ))}
        </div>
        <label className={label}>
          Name
          <input className={input} value={name} maxLength={200} onChange={(e) => setName(e.target.value)} placeholder={type === "faction" ? "The Tide Guild" : type === "npc" ? "Harbormaster Quell" : "The drowned chapel"} />
        </label>
        <label className={label}>
          {type === "faction" ? "One fact about it" : type === "npc" ? "2 or 3 facts, one per line" : "What it is, and how it ties to the rest"}
          <textarea className={textarea} rows={3} maxLength={2000} value={facts} onChange={(e) => setFacts(e.target.value)} placeholder={type === "npc" ? "Takes bribes in salt, not coin\nAfraid of the water" : ""} />
        </label>
        <div className="flex flex-wrap gap-2">
          {type !== "location" && factions.length > 0 && (
            <label className={`${label} min-w-[10rem] flex-1`}>
              {type === "npc" ? "Belongs to" : "Opposes"}
              <select className={select} value={linkId} onChange={(e) => setLinkId(e.target.value)}>
                <option value="">{type === "npc" ? "No faction yet" : "No one yet"}</option>
                {factions.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name}
                  </option>
                ))}
              </select>
            </label>
          )}
          <label className={`${label} min-w-[10rem] flex-1`}>
            Made by
            <select className={select} value={by} onChange={(e) => setBy(e.target.value)}>
              <option value="">The table</option>
              {players.map((p) => (
                <option key={p.id} value={p.name}>
                  {p.name}
                </option>
              ))}
            </select>
          </label>
        </div>
        <button type="button" className={`${button} self-start`} disabled={pending || !name.trim()} onClick={add}>
          Add {KIND_LABEL[type].one.toLowerCase()}
        </button>
        <ZeroSuggestPanel
          key={`ai-${type}`}
          kind={type}
          fields={fields}
          suggest={suggest ? (req) => suggest({ ...req, draft: { name, facts } }) : undefined}
          why={aiWhy}
          useLabel="Put in the form"
          onUse={(o) => {
            setName(o.title);
            setFacts(o.text);
          }}
        />
      </div>
    </div>
  );
}

function PickStep({ worldId, campaignId, fields, pending, onSave }: { worldId: string; campaignId: string; fields: Record<string, string>; pending: boolean; onSave: (v: Record<string, string>, ok?: string) => void }) {
  const conflicts = listLines(fields.conflicts);
  const picked = pickedConflicts(fields);
  if (conflicts.length === 0) return <p className="text-sm text-muted">No conflicts yet. Add them in the Conflicts step first.</p>;
  return (
    <div className="flex flex-col gap-3">
      <fieldset className="flex flex-col gap-1.5">
        <legend className="text-sm font-medium">
          Start with these <span className="text-muted">({picked.length} picked, about 3 is right)</span>
        </legend>
        {conflicts.map((c) => (
          <label key={c} className="flex min-h-9 items-start gap-2 text-sm">
            <input type="checkbox" className="mt-1 size-4" checked={picked.includes(c)} disabled={pending} onChange={() => onSave({ conflicts_picked: togglePick(fields, c), ...(picked.includes(c) && fields.session_one === c ? { session_one: "" } : {}) }, "Saved.")} />
            <span>{c}</span>
          </label>
        ))}
      </fieldset>
      <label className={label}>
        For session 1
        <select className={select} value={fields.session_one ?? ""} disabled={pending} onChange={(e) => onSave({ session_one: e.target.value }, "Saved.")}>
          <option value="">Pick one</option>
          {(picked.length ? picked : conflicts).map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
      </label>
      <p className="text-sm">
        Next, each player starts their arc.{" "}
        <Link href={`/w/${worldId}/c/${campaignId}/story/characters`} className="font-medium text-accent underline-offset-2 hover:underline">
          Open the Character arcs sheet
        </Link>
      </p>
    </div>
  );
}
