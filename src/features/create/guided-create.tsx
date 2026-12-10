"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useRef, useState, useTransition } from "react";
import { button, buttonQuiet, input } from "@/components/ui/styles";
import { typeDef } from "@/features/lore/registry";
import type { SearchEntry } from "@/features/lore/search";
import { createGuided, suggestLines } from "./actions";
import { AddPicker, KindTile, orderedKinds, readQuery, rememberPick, type AddExtra } from "./add-picker";
import { ADD_KINDS, addHref, type AddKind } from "./catalog";
import { ChoiceSelect } from "./choice-select";
import { hasLineRoll, randomLine, type CultureSample } from "./generators";
import { picksFor, type Pick } from "./plan";
import { DiceIcon, NameRoller, QuillIcon } from "./rollers";

export type GuidedDefaults = { name?: string; summary?: string; links?: string[]; from?: string; session?: string };

type Props = {
  worldId: string;
  type?: string;
  campaigns: { id: string; name: string }[];
  defaultCampaignId?: string;
  index: SearchEntry[];
  defaults?: GuidedDefaults;
  aiReady: boolean;
  /** The world's cultures, for the name generator. */
  cultures?: CultureSample[];
  /** Values the DM typed before for suggested fields, keyed "npc.role". */
  known?: Record<string, string[]>;
  /** Dev preview: Create and Suggest answer locally, nothing is saved. */
  preview?: boolean;
};

const chip = (on: boolean) =>
  `inline-flex min-h-10 items-center gap-1.5 rounded-full border px-3.5 text-sm transition sm:min-h-9 ${on ? "border-accent bg-accent-soft font-semibold text-text" : "border-border bg-surface text-text hover:bg-surface-2"}`;

/** Kinds this flow saves itself. A quick idea goes to the inbox page instead. */
const inFlow = (k: AddKind) => k.entity && k.key !== "inbox";

/** The guided add flow (picker A, then name, quick picks, one line, review). */
export function GuidedCreate(props: Props) {
  const [type, setType] = useState(ADD_KINDS.some((k) => k.key === props.type && inFlow(k)) ? props.type : undefined);
  const [extra, setExtra] = useState<AddExtra>({});
  const router = useRouter();
  // Back to the picker with nothing kept: after a save (Next keeps this page's state for Back,
  // so it must not still hold the saved entry) and on Discard.
  const reset = () => {
    setType(undefined);
    setExtra({});
    const u = new URL(window.location.href);
    for (const k of ["type", "name", "summary", "links", "from", "session"]) u.searchParams.delete(k);
    window.history.replaceState(window.history.state, "", u);
  };
  if (!type) {
    return (
      <PickStep
        index={props.index}
        onPick={(k, x) => {
          rememberPick(k.key);
          if (inFlow(k)) {
            setExtra(x);
            setType(k.key);
            const u = new URL(window.location.href);
            u.searchParams.set("type", k.key);
            window.history.replaceState(null, "", u);
          } else router.push(addHref(k.key, { worldId: props.worldId, campaignId: props.defaultCampaignId, ...x }));
        }}
      />
    );
  }
  const d = props.defaults ?? {};
  const defaults: GuidedDefaults = { ...d, name: extra.name ?? d.name, summary: extra.summary ?? d.summary, links: [...new Set([...(d.links ?? []), ...(extra.links ?? [])])] };
  return <Flow key={type} {...props} defaults={defaults} type={type} onChangeType={() => setType(undefined)} onDone={reset} />;
}

function PickStep({ onPick, index }: { onPick: (k: AddKind, extra: AddExtra) => void; index: SearchEntry[] }) {
  const [q, setQ] = useState("");
  const [active, setActive] = useState(0);
  const [group, setGroup] = useState<string | null>(null);
  const kinds = orderedKinds(q, index, group);
  return (
    <section className="flex flex-col rounded-xl border border-border bg-surface" aria-labelledby="pick-h">
      <div className="flex flex-col gap-3 border-b border-border p-4">
        <h1 id="pick-h" className="text-2xl font-semibold tracking-tight">
          What do you want to add?
        </h1>
        <input
          autoFocus
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setActive(0);
          }}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") {
              e.preventDefault();
              setActive((a) => (a + 1) % Math.max(kinds.length, 1));
            } else if (e.key === "ArrowUp") {
              e.preventDefault();
              setActive((a) => (a - 1 + kinds.length) % Math.max(kinds.length, 1));
            } else if (e.key === "Enter" && kinds[active]) {
              e.preventDefault();
              onPick(kinds[active], readQuery(q, index).extra);
            }
          }}
          placeholder="Search, type a name, or describe it: “a smuggler who owes Brann money”"
          aria-label="Search what to add"
          className={input}
        />
      </div>
      <AddPicker q={q} active={active} onPick={onPick} onHover={setActive} index={index} group={group} onGroup={(g) => { setGroup(g); setActive(0); }} />
    </section>
  );
}

type Values = { name: string; campaignId: string; summary: string; picks: Record<string, string>; links: string[] };

function Flow({ worldId, type, campaigns, defaultCampaignId, index, defaults = {}, aiReady, preview, onChangeType, onDone, cultures = [], known = {} }: Props & { type: string; onChangeType: () => void; onDone: () => void }) {
  const router = useRouter();
  const def = typeDef(type);
  const kind = ADD_KINDS.find((k) => k.key === type) ?? { badge: def.badge, tone: "story" as const, label: def.label };
  const picks = useMemo(() => picksFor(type, known), [type, known]);
  const steps = ["Name", ...(picks.length ? ["Quick picks"] : []), "One line", "Review"];
  const [step, setStep] = useState(0);
  const [dir, setDir] = useState<"next" | "back">("next");
  const blank = (keep?: Values): Values => ({
    name: keep ? "" : (defaults.name ?? ""),
    campaignId: keep?.campaignId ?? defaultCampaignId ?? campaigns[0]?.id ?? "",
    summary: keep ? "" : (defaults.summary ?? ""),
    // "Add another" keeps the place, faction and other links, which usually repeat.
    picks: keep ? Object.fromEntries(Object.entries(keep.picks).filter(([k]) => picks.some((p) => p.key === k && p.kind === "link"))) : {},
    links: keep?.links ?? defaults.links ?? [],
  });
  const [v, setV] = useState<Values>(() => blank());
  const [lines, setLines] = useState<string[] | null>(null);
  const [aiError, setAiError] = useState("");
  const [error, setError] = useState("");
  const [discarding, setDiscarding] = useState(false);
  const [added, setAdded] = useState<{ id: string; name: string } | null>(null);
  const [pending, start] = useTransition();
  const [suggesting, startSuggest] = useTransition();
  const nameRef = useRef<HTMLInputElement>(null);

  const label = steps[step];
  const last = step === steps.length - 1;
  const needsCampaign = def.scope === "campaign";
  const byId = useMemo(() => new Map(index.map((e) => [e.id, e])), [index]);
  const shownName = v.name.trim() || `Unnamed ${def.label}`;
  const dirty = Boolean(v.name.trim() || v.summary.trim() || Object.values(v.picks).some(Boolean));

  const go = (n: number) => {
    setDir(n > step ? "next" : "back");
    setStep(n);
    setError("");
  };
  const set = (key: string, val: string) => setV((x) => ({ ...x, picks: { ...x.picks, [key]: x.picks[key] === val ? "" : val } }));
  const put = (key: string, val: string) => setV((x) => ({ ...x, picks: { ...x.picks, [key]: val } }));
  const rollPick = (p: Pick) => (p.kind === "choice" || p.kind === "status" ? p.options[Math.floor(Math.random() * p.options.length)] : p.kind === "check" ? (Math.random() < 0.5 ? "yes" : "") : "");
  const rollable = picks.filter((p) => p.kind !== "link");
  const rollRest = () => setV((x) => ({ ...x, picks: { ...Object.fromEntries(rollable.map((p) => [p.key, rollPick(p)])), ...Object.fromEntries(Object.entries(x.picks).filter(([, val]) => val)) } }));
  const lineNames = useMemo(() => ({ npcs: index.filter((e) => e.type === "npc").map((e) => e.name), places: index.filter((e) => e.type === "location").map((e) => e.name) }), [index]);
  const canRollLine = hasLineRoll(type);
  const pickLines = (ps: Pick[]) =>
    ps
    .map((p) => {
      const val = v.picks[p.key];
      if (!val) return "";
      return `${p.label}: ${p.kind === "link" ? (byId.get(val)?.name ?? "") : val}`;
    })
    .filter(Boolean)
    .join("; ");
  const picksText = pickLines(picks);
  const reviewText = pickLines(picks.filter((p) => p.kind !== "status"));

  function create(then: "open" | "another" | "edit" | "draft") {
    if (needsCampaign && !v.campaignId) {
      setError(`Pick a campaign for this ${def.label.toLowerCase()} first.`);
      go(0);
      return;
    }
    start(async () => {
      const { status = "", ...fields } = v.picks;
      const res = preview
        ? { ok: true as const, id: "00000000-0000-4000-8000-000000000999", name: shownName }
        : await createGuided({ worldId, campaignId: v.campaignId || undefined, type, name: v.name, summary: v.summary, status, fields, links: v.links, from: defaults.from, session: defaults.session });
      if (!res.ok) {
        setError(res.error);
        return;
      }
      if (then === "another") {
        setAdded({ id: res.id, name: res.name });
        setV(blank(v));
        setLines(null);
        setDir("back");
        setStep(0);
        requestAnimationFrame(() => nameRef.current?.focus());
        return;
      }
      // Dev preview stands in a sample page for the new entry, so Back can be tested.
      router.push(preview ? "/dev/m1/form" : `/w/${worldId}/lore/${res.id}${then === "edit" ? "/edit" : then === "draft" ? "/edit?draft=ai" : ""}`);
      onDone();
    });
  }

  function suggest() {
    setAiError("");
    startSuggest(async () => {
      const res = preview
        ? { ok: true as const, lines: [`${shownName} wants the party to sneak one crate past the harbor watch.`, `${shownName} owes the Salt Knives more than they can pay.`, `${shownName} is selling a map that leads somewhere nobody returns from.`] }
        : await suggestLines({ worldId, campaignId: v.campaignId || undefined, type, name: v.name, picks: picksText });
      if (res.ok) setLines(res.lines);
      else setAiError(res.error);
    });
  }

  return (
    <section className="flex flex-col rounded-xl border border-border bg-surface" aria-label={`Add a ${def.label}`}>
      <div className="flex items-center gap-3 border-b border-border px-4 py-3">
        <span className="max-sm:hidden">
          <KindTile kind={kind} />
        </span>
        <ol className="flex min-w-0 flex-1 items-center gap-1 sm:gap-1.5" aria-label="Steps">
          {steps.map((s, i) => (
            <li key={s} aria-current={i === step ? "step" : undefined} className={`flex items-center gap-1.5 text-xs font-semibold ${i === step ? "text-text" : "text-muted"}`}>
              {i > 0 && <span aria-hidden className="h-px w-2 bg-border sm:w-3" />}
              <span aria-hidden className={`grid size-6 place-items-center rounded-full text-[11px] ${i === step ? "bg-accent text-accent-text" : i < step ? "bg-accent-soft text-accent" : "bg-surface-2"}`}>
                {i < step ? "✓" : i + 1}
              </span>
              <span className={i === step ? "" : "max-sm:sr-only"}>{s}</span>
            </li>
          ))}
        </ol>
        <button type="button" onClick={() => (dirty ? setDiscarding(true) : onDone())} className="min-h-9 shrink-0 rounded-md px-2.5 text-sm text-muted hover:bg-surface-2 hover:text-text">
          Discard
        </button>
        <button type="button" onClick={() => (window.history.length > 1 ? router.back() : router.push(`/w/${worldId}/lore`))} aria-label="Close" className="grid size-9 shrink-0 place-items-center rounded-md border border-border text-muted hover:text-text">
          ✕
        </button>
      </div>

      {discarding && (
        <div role="alertdialog" aria-label={`Discard this ${def.label}?`} className="flex flex-wrap items-center gap-2 border-b border-border bg-surface-2 px-4 py-3 text-sm">
          <span className="flex-1">
            Discard {v.name.trim() ? <b>{v.name.trim()}</b> : `this ${/^[A-Z]{2,}$/.test(def.label) ? def.label : def.label.toLowerCase()}`}? Nothing has been saved yet.
          </span>
          <button type="button" onClick={() => setDiscarding(false)} className={buttonQuiet}>
            Keep going
          </button>
          <button type="button" onClick={onDone} className="inline-flex min-h-11 shrink-0 items-center rounded-md bg-bad px-4 text-sm font-semibold text-bg hover:opacity-90 sm:min-h-9">
            Discard it
          </button>
        </div>
      )}

      {added && (
        <p role="status" className="flex flex-wrap items-center gap-2 border-b border-border bg-accent-soft px-4 py-2 text-sm">
          <span>
            Added <b>{added.name}</b>.
          </span>
          {!preview && (
            <Link href={`/w/${worldId}/lore/${added.id}`} className="font-semibold text-accent underline underline-offset-2">
              Open it
            </Link>
          )}
        </p>
      )}

      <div key={step} className={`flex min-h-[22rem] flex-col gap-4 px-4 py-5 sm:px-6 step-in-${dir}`}>
        {label === "Name" && (
          <>
            <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">{def.key === "npc" || def.key === "pc" || def.key === "deity" ? "What's their name?" : `What's the ${def.label.toLowerCase()} called?`}</h1>
            <input
              ref={nameRef}
              autoFocus
              value={v.name}
              maxLength={200}
              onChange={(e) => setV((x) => ({ ...x, name: e.target.value }))}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  go(1);
                }
              }}
              placeholder={`Unnamed ${def.label}`}
              aria-label="Name"
              className={`${input} min-h-14 text-lg sm:min-h-12 sm:text-lg`}
            />
            <NameRoller type={type} cultures={cultures} onRoll={(n) => setV((x) => ({ ...x, name: n }))} />
            <p className="text-sm text-muted">Leave it blank and it saves as “Unnamed {def.label}”. You can rename it any time.</p>
            {needsCampaign && campaigns.length > 1 && (
              <div className="flex flex-col gap-2">
                <span className="text-xs font-semibold tracking-wide text-muted uppercase">Campaign</span>
                <div className="flex flex-wrap gap-2">
                  {campaigns.map((c) => (
                    <button key={c.id} type="button" aria-pressed={v.campaignId === c.id} onClick={() => setV((x) => ({ ...x, campaignId: c.id }))} className={chip(v.campaignId === c.id)}>
                      {c.name}
                    </button>
                  ))}
                </div>
              </div>
            )}
            {needsCampaign && campaigns.length === 0 && <p className="text-sm text-bad">This lives in a campaign. Make a campaign first.</p>}
          </>
        )}

        {label === "Quick picks" && (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">Pick what fits. Skip anything.</h1>
              {rollable.length > 0 && (
                <button type="button" onClick={rollRest} className={buttonQuiet}>
                  <DiceIcon />
                  Roll the empty ones
                </button>
              )}
            </div>
            <div className="grid gap-x-6 gap-y-4 sm:grid-cols-2">
              {picks.map((p) => (
                <PickRow key={p.key} pick={p} value={v.picks[p.key] ?? ""} index={index} onSet={set} onPut={put} onRoll={p.kind === "link" ? undefined : () => put(p.key, rollPick(p))} />
              ))}
            </div>
          </>
        )}

        {label === "One line" && (
          <>
            <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">{def.summaryHint || "Sum it up in one line"}</h1>
            <input
              autoFocus
              value={v.summary}
              maxLength={500}
              onChange={(e) => setV((x) => ({ ...x, summary: e.target.value }))}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  go(step + 1);
                }
              }}
              placeholder="One line is plenty. Skip it if you like."
              aria-label="One line"
              className={`${input} min-h-12`}
            />
            {canRollLine && (
              <button type="button" onClick={() => setV((x) => ({ ...x, summary: randomLine(type, Math.random, lineNames) ?? x.summary }))} className={`${buttonQuiet} self-start`}>
                <DiceIcon />
                Random line
              </button>
            )}
            {aiReady && (
              <div className="flex flex-col gap-2">
                <button type="button" onClick={suggest} disabled={suggesting} className={`${buttonQuiet} self-start`}>
                  <QuillIcon />
                  {suggesting ? "Thinking…" : lines ? "Suggest 3 more" : "Suggest 3 from your lore"}
                </button>
                {aiError && <p className="text-sm text-bad">{aiError}</p>}
                {lines && (
                  <div className="flex flex-col gap-2" role="group" aria-label="Suggestions">
                    {lines.map((l) => (
                      <button key={l} type="button" aria-pressed={v.summary === l} onClick={() => setV((x) => ({ ...x, summary: l }))} className={`rounded-lg border px-3 py-2 text-left text-sm ${v.summary === l ? "border-accent bg-accent-soft" : "border-dashed border-border hover:bg-surface-2"}`}>
                        {l}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </>
        )}

        {label === "Review" && (
          <>
            <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">Ready to add {shownName}</h1>
            <div className="flex gap-4 rounded-lg border border-border bg-bg p-4">
              <span aria-hidden style={{ color: `var(--type-${kind.tone})`, backgroundColor: `var(--type-${kind.tone}-soft)` }} className="grid size-16 shrink-0 place-items-center rounded-xl text-xl font-bold sm:size-24 sm:text-3xl">
                {kind.badge}
              </span>
              <div className="flex min-w-0 flex-col gap-1.5">
                <p className="text-lg font-semibold">{shownName}</p>
                <p className="text-sm text-muted">
                  {def.label}
                  {v.picks.status ? ` · ${v.picks.status}` : ""}
                  {needsCampaign && v.campaignId ? ` · ${campaigns.find((c) => c.id === v.campaignId)?.name ?? ""}` : ""}
                </p>
                {v.summary && <p>{v.summary}</p>}
                {reviewText && <p className="text-sm text-muted">{reviewText}</p>}
                {v.links.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5 text-sm">
                    <span className="text-muted">Connected to</span>
                    {v.links.map((id) => (
                      <button key={id} type="button" onClick={() => setV((x) => ({ ...x, links: x.links.filter((l) => l !== id) }))} className="rounded-full border border-border px-2 py-0.5" aria-label={`Remove ${byId.get(id)?.name ?? "link"}`}>
                        {byId.get(id)?.name ?? "Linked entry"} ✕
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
            {defaults.session && <p className="text-sm text-muted">It also goes into this session&apos;s prep.</p>}
            {defaults.from && <p className="text-sm text-muted">The idea it came from moves into its DM notes and leaves your inbox.</p>}
            <div className="flex flex-col gap-2">
              <p className="text-sm font-semibold">How do you want to fill in the rest?</p>
              <div className="grid gap-3 sm:grid-cols-2">
                {aiReady && (
                  <button type="button" onClick={() => create("draft")} disabled={pending} className="flex flex-col gap-1 rounded-lg border border-accent bg-accent-soft p-4 text-left transition hover:shadow-md disabled:opacity-60">
                    <span className="flex items-center gap-2 font-semibold">
                      <QuillIcon className="text-accent" />
                      Draft the rest with AI
                    </span>
                    <span className="text-sm text-muted">{draftBlurb(type)} You check it and press Save; nothing is kept until you do.</span>
                  </button>
                )}
                <button type="button" onClick={() => create("edit")} disabled={pending} className="flex flex-col gap-1 rounded-lg border border-border bg-surface p-4 text-left transition hover:shadow-md disabled:opacity-60">
                  <span className="font-semibold">Fill it in myself</span>
                  <span className="text-sm text-muted">Opens every field for this {/^[A-Z]{2,}$/.test(def.label) ? def.label : def.label.toLowerCase()}. Best when you know exactly what you want, or it matters a lot.</span>
                </button>
              </div>
            </div>
          </>
        )}
        {error && (
          <p role="alert" className="text-sm text-bad">
            {error}
          </p>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2 border-t border-border px-4 py-3">
        {step === 0 ? (
          <button type="button" onClick={onChangeType} className={`${buttonQuiet} border-transparent text-muted`}>
            Change type
          </button>
        ) : (
          <button type="button" onClick={() => go(step - 1)} className={`${buttonQuiet} border-transparent text-muted`}>
            Back
          </button>
        )}
        <span className="flex-1" />
        {!last && step > 0 && (
          <button type="button" onClick={() => create("open")} disabled={pending} className={buttonQuiet}>
            Create now
          </button>
        )}
        {!last && (
          <button type="button" onClick={() => go(step + 1)} className={button}>
            Next
          </button>
        )}
        {last && (
          <div className="flex gap-2 max-sm:w-full">
            <button type="button" onClick={() => create("another")} disabled={pending} className={`${buttonQuiet} max-sm:flex-1`}>
              Save and add another
            </button>
            <button type="button" onClick={() => create("open")} disabled={pending} className={`${button} max-sm:flex-1`}>
              {pending ? "Adding…" : "Just save it"}
            </button>
          </div>
        )}
      </div>
    </section>
  );
}

/** One line on what "Draft the rest" fills in for this type. */
function draftBlurb(type: string) {
  const def = typeDef(type);
  if (type === "npc") return "Voice, three things they'd say, how they act under pressure, and a secret.";
  const names = def.fields.filter((f) => f.kind === "text" || f.kind === "long").slice(0, 3).map((f) => f.label.toLowerCase());
  return names.length ? `AI writes the ${names.join(", ")} and the rest from your lore.` : "AI writes notes for it from your lore.";
}

/** A quick pick: chips for two or three options, a dropdown with search for anything longer. */
function PickRow({ pick, value, index, onSet, onPut, onRoll }: { pick: Pick; value: string; index: SearchEntry[]; onSet: (k: string, v: string) => void; onPut: (k: string, v: string) => void; onRoll?: () => void }) {
  const head = (
    <span className="flex items-center gap-2 text-xs font-semibold tracking-wide text-muted uppercase">
      {pick.label}
      {"dm" in pick && pick.dm && <span className="rounded-full bg-dm-only-soft px-2 py-px text-[10px] text-dm-only normal-case">only you see this</span>}
      {onRoll && (
        <button type="button" onClick={onRoll} aria-label={`Random ${pick.label.toLowerCase()}`} title="Random" className="-my-1 ml-auto grid size-7 place-items-center rounded-md normal-case hover:bg-surface-2 hover:text-text">
          <DiceIcon size={14} />
        </button>
      )}
    </span>
  );
  if (pick.kind === "check") {
    return (
      <div className="flex flex-col gap-2">
        {head}
        <div className="flex gap-2">
          {["yes", ""].map((o) => (
            <button key={o || "no"} type="button" aria-pressed={value === o} onClick={() => onPut(pick.key, o)} className={chip(value === o)}>
              {o ? "Yes" : "No"}
            </button>
          ))}
        </div>
      </div>
    );
  }
  if (pick.kind === "link") {
    const pool = index.filter((e) => !pick.linkTypes || pick.linkTypes.includes(e.type));
    const types = (pick.linkTypes ?? []).map((t) => typeDef(t).plural.toLowerCase()).join(" or ") || "entries";
    if (pool.length === 0)
      return (
        <div className="flex flex-col gap-2">
          {head}
          <p className="text-sm text-muted">No {types} yet. Link one later from its page.</p>
        </div>
      );
    if (pool.length <= 3)
      return (
        <div className="flex flex-col gap-2">
          {head}
          <div className="flex flex-wrap gap-2">
            {pool.map((e) => (
              <button key={e.id} type="button" aria-pressed={value === e.id} onClick={() => onSet(pick.key, e.id)} className={chip(value === e.id)}>
                {e.name}
              </button>
            ))}
          </div>
        </div>
      );
    const options = [...pool]
      .sort((a, b) => typeDef(a.type).plural.localeCompare(typeDef(b.type).plural) || a.name.localeCompare(b.name))
      .map((e) => ({ value: e.id, label: e.name, group: (pick.linkTypes?.length ?? 0) === 1 ? undefined : typeDef(e.type).plural }));
    return (
      <div className="flex flex-col gap-2">
        {head}
        <ChoiceSelect label={pick.label} value={value} options={options} placeholder={`Choose from your ${types}`} onChange={(v) => onPut(pick.key, v)} />
      </div>
    );
  }
  const multi = pick.kind === "choice" && pick.multi;
  if (pick.options.length <= 3 && !multi) {
    return (
      <div className="flex flex-col gap-2">
        {head}
        <div className="flex flex-wrap gap-2">
          {pick.options.map((o) => (
            <button key={o} type="button" aria-pressed={value === o} onClick={() => onSet(pick.key, o)} className={chip(value === o)}>
              {o}
            </button>
          ))}
        </div>
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-2">
      {head}
      <ChoiceSelect
        label={pick.label}
        value={value}
        multi={multi}
        allowCustom={pick.kind === "choice" && pick.custom}
        options={pick.options.map((o) => ({ value: o, label: o[0].toUpperCase() + o.slice(1), group: pick.kind === "choice" && pick.mine?.length ? (pick.mine.includes(o) ? "Yours" : "Suggested") : undefined }))}
        onChange={(v) => onPut(pick.key, v)}
      />
    </div>
  );
}
