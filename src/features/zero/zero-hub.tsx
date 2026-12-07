"use client";

import Link from "next/link";
import { useEffect, useState, useTransition, type ReactNode } from "react";
import { button, buttonQuiet, card, input, label, select, textarea } from "@/components/ui/styles";
import { BUILD_STEPS, stepDone, type CastRow } from "./build";
import { BuildWorld, type BuildActions } from "./build-world";
import { suggestZero } from "@/features/ai/zero-suggest";
import type { ZeroAsk } from "./zero-suggest-panel";
import type { ZeroAnswer, ZeroGuide, ZeroPc } from "./data";
import { DEFAULT_CHECK_INS, DEFAULT_X_CARD, drawQuestion, INTAKE, intakeDone, parseBonds, QUESTIONS, unbonded, type Bond } from "./zero";

type Actions = {
  saveGuide: (p: { worldId: string; campaignId: string; pitch: string; fields: Record<string, string> }) => Promise<unknown>;
  savePcFields: (p: { worldId: string; campaignId: string; id: string; values: Record<string, string> }) => Promise<unknown>;
  saveBonds: (p: { worldId: string; campaignId: string; id: string; bonds: Bond[] }) => Promise<unknown>;
  saveAnswer: (p: { worldId: string; campaignId: string; pcId: string; question: string; answer: string; name?: string; share: boolean }) => Promise<ZeroAnswer>;
} & BuildActions;

type Ctx = { worldId: string; campaignId: string; actions: Actions; preview: boolean };

const errorText = (e: unknown) => (e instanceof Error ? e.message : "Couldn't save");
// One meeting in two parts (Stage 9, Q28): session −1 first, then session 0.
const SECTIONS = [
  ["guide", "Campaign guide"],
  ["safety", "Safety tools"],
  ["build", "Build the world"],
  ["questions", "World questions"],
  ["bonds", "Party bonds"],
  ["backstories", "Goals and backstories"],
] as const;
const PART_AT: Record<number, string> = { 0: "Part 1 · Before characters", 2: "Part 2 · Build together" };

/**
 * Session zero (F-02.02), one step at a time (layout pick, Dec 6 2026): a step list with check marks,
 * only the current part on screen, Back and Next under it. Every part stays mounted, so text typed in
 * one step is still there after a look at another. `#bonds` and the other section links open that step.
 */
export function ZeroHub({
  worldId,
  campaignId,
  pitch,
  guide,
  pcs: initialPcs,
  answers: initialAnswers,
  cast = [],
  factions = [],
  actions,
  playerGuideHref,
  preview = false,
  ai,
  suggest,
}: {
  worldId: string;
  campaignId: string;
  pitch: string;
  guide: ZeroGuide;
  pcs: ZeroPc[];
  answers: ZeroAnswer[];
  cast?: CastRow[];
  factions?: { id: string; name: string }[];
  actions: Actions;
  playerGuideHref?: string;
  preview?: boolean;
  /** Session zero AI help runs when `ai.ready`; otherwise `ai.why` explains. Previews pass `suggest`. */
  ai?: { ready: boolean; why?: string };
  suggest?: ZeroAsk;
}) {
  const ask: ZeroAsk | undefined = suggest ?? (ai?.ready ? (req) => suggestZero({ worldId, campaignId, ...req }) : undefined);
  const ctx: Ctx = { worldId, campaignId, actions, preview };
  const [pcs, setPcs] = useState(initialPcs);
  const patchPc = (id: string, values: Record<string, string>) => setPcs((all) => all.map((p) => (p.id === id ? { ...p, fields: { ...p.fields, ...values } } : p)));

  const [step, setStep] = useState(0);
  const [guideFields, setGuideFields] = useState<Record<string, string>>(guide?.fields ?? {});
  const [guidePitch, setGuidePitch] = useState(guide?.summary || pitch);
  const [answered, setAnswered] = useState(initialAnswers.length);
  const [built, setBuilt] = useState(() => BUILD_STEPS.every((b) => stepDone(b.key, guide?.fields ?? {}, cast)));
  useEffect(() => {
    const open = () => {
      const i = SECTIONS.findIndex(([k]) => `#${k}` === window.location.hash);
      if (i >= 0) setStep(i);
    };
    open();
    window.addEventListener("hashchange", open);
    return () => window.removeEventListener("hashchange", open);
  }, []);
  const go = (i: number) => {
    setStep(i);
    window.history.replaceState(null, "", `#${SECTIONS[i][0]}`);
    document.getElementById("zero-step")?.scrollIntoView({ block: "nearest" });
  };
  const done: Record<(typeof SECTIONS)[number][0], boolean> = {
    build: built,
    guide: !!guidePitch.trim() && !!(guideFields.tone ?? "").trim(),
    safety: !!((guideFields.lines ?? "").trim() || (guideFields.veils ?? "").trim()),
    questions: pcs.length > 0 && answered >= pcs.length,
    bonds: pcs.length > 1 && unbonded(pcs).length === 0,
    backstories: pcs.length > 0 && pcs.every((p) => intakeDone(p.fields) === INTAKE.length),
  };
  const count = SECTIONS.filter(([k]) => done[k]).length;
  const panel = (i: number, children: ReactNode) => (
    <div hidden={step !== i} className="flex flex-col gap-8">
      {children}
    </div>
  );

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-5 lg:grid-cols-[14.5rem_minmax(0,1fr)]">
      <div className="shadow-card flex min-w-0 flex-col gap-2 rounded-xl border border-border bg-surface p-2.5 lg:sticky lg:top-20">
        <p className="eyebrow px-2 pt-1" data-testid="zero-progress">
          Step {step + 1} of {SECTIONS.length} · {count} done
        </p>
        <nav aria-label="Session zero sections" className="-mx-1 flex gap-1 overflow-x-auto px-1 [scrollbar-width:none] lg:mx-0 lg:flex-col lg:gap-0.5 lg:overflow-visible lg:px-0">
          {SECTIONS.map(([k, l], i) => [
            PART_AT[i] && (
              <p key={`part-${i}`} className="eyebrow hidden px-2.5 pt-2 pb-0.5 first:pt-0 lg:block">
                {PART_AT[i]}
              </p>
            ),
            <button
              key={k}
              type="button"
              aria-current={step === i ? "step" : undefined}
              aria-label={done[k] ? `${l} (done)` : undefined}
              onClick={() => go(i)}
              className={`flex min-h-11 shrink-0 items-center gap-2.5 rounded-lg px-2.5 text-left text-sm whitespace-nowrap sm:min-h-9 ${step === i ? "bg-accent-soft font-semibold text-accent" : "font-medium text-text hover:bg-surface-2"}`}
            >
              <span
                aria-hidden
                className={`grid size-5.5 shrink-0 place-items-center rounded-full border text-[11px] leading-none ${done[k] ? "border-good bg-good text-surface" : step === i ? "border-accent font-bold text-accent" : "border-border bg-surface text-muted"}`}
              >
                {done[k] ? "✓" : i + 1}
              </span>
              {l}
            </button>,
          ])}
        </nav>
        <div className="mx-2 mb-1.5 h-1.5 overflow-hidden rounded-full bg-surface-2" aria-hidden>
          <div className="h-full rounded-full bg-accent transition-[width]" style={{ width: `${(count / SECTIONS.length) * 100}%` }} />
        </div>
      </div>
      <div id="zero-step" className="flex min-w-0 scroll-mt-20 flex-col gap-6">
        {panel(
          2,
          <BuildWorld
            worldId={worldId}
            campaignId={campaignId}
            fields={guide?.fields ?? {}}
            cast={cast}
            factions={factions}
            players={pcs.map((p) => ({ id: p.id, name: p.fields.player ? `${p.name} (${p.fields.player})` : p.name }))}
            actions={actions}
            preview={preview}
            suggest={ask}
            aiWhy={ai && !ai.ready ? (ai.why ?? "AI is unavailable.") : undefined}
            onDone={setBuilt}
          />,
        )}
        <GuideSections
          ctx={ctx}
          pitch={guide?.summary || pitch}
          fields={guide?.fields ?? {}}
          playerGuideHref={playerGuideHref}
          show={step === 0 ? "guide" : step === 1 ? "safety" : null}
          onSaved={(p, f) => {
            setGuidePitch(p);
            setGuideFields(f);
          }}
        />
        {panel(3, <Questions ctx={ctx} pcs={pcs} initial={initialAnswers} onAnswered={() => setAnswered((n) => n + 1)} />)}
        {panel(4, <Bonds ctx={ctx} pcs={pcs} onSaved={(id, bonds) => patchPc(id, { bonds })} />)}
        {panel(5, <Backstories ctx={ctx} pcs={pcs} onSaved={patchPc} />)}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-4">
          {step > 0 ? (
            <button type="button" className={buttonQuiet} onClick={() => go(step - 1)}>
              ← {SECTIONS[step - 1][1]}
            </button>
          ) : (
            <span />
          )}
          {step < SECTIONS.length - 1 && (
            <button type="button" className={button} onClick={() => go(step + 1)}>
              Next part: {SECTIONS[step + 1][1]} →
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

function useSave() {
  const [msg, setMsg] = useState("");
  const [pending, start] = useTransition();
  const run = (f: () => Promise<unknown>, ok = "Saved.") => {
    setMsg("");
    start(async () => {
      try {
        await f();
        setMsg(ok);
      } catch (e) {
        setMsg(errorText(e));
      }
    });
  };
  return { msg, pending, run, setMsg };
}

function Status({ msg }: { msg: string }) {
  return msg ? (
    <p role="status" className="text-sm text-muted">
      {msg}
    </p>
  ) : null;
}

function GuideSections({ ctx, pitch: initialPitch, fields: initial, playerGuideHref, show, onSaved }: { ctx: Ctx; pitch: string; fields: Record<string, string>; playerGuideHref?: string; show: "guide" | "safety" | null; onSaved: (pitch: string, fields: Record<string, string>) => void }) {
  const [pitch, setPitch] = useState(initialPitch);
  const [f, setF] = useState<Record<string, string>>({ x_card: DEFAULT_X_CARD, check_ins: DEFAULT_CHECK_INS, ...initial });
  const guide = useSave();
  const safety = useSave();
  const set = (k: string) => (e: { target: { value: string } }) => setF((all) => ({ ...all, [k]: e.target.value }));
  const save = (s: ReturnType<typeof useSave>) =>
    s.run(async () => {
      if (!ctx.preview) await ctx.actions.saveGuide({ worldId: ctx.worldId, campaignId: ctx.campaignId, pitch, fields: f });
      onSaved(pitch, f);
    }, "Saved and shared with your players.");

  return (
    <>
      <section id="guide" hidden={show !== "guide"} className="flex scroll-mt-20 flex-col gap-3" aria-labelledby="guide-h">
        <div>
          <h2 id="guide-h" className="text-lg font-semibold">
            Campaign guide
          </h2>
          <p className="text-sm text-muted">What players read before they make characters. Truths tagged #truth and your house rules show with it.</p>
        </div>
        <div className={`${card} flex flex-col gap-3`}>
          <label className={label}>
            Pitch
            <input className={input} value={pitch} maxLength={500} onChange={(e) => setPitch(e.target.value)} placeholder="A fog-bound harbor town where every debt comes due" />
          </label>
          <label className={label}>
            Tone
            <textarea className={textarea} rows={2} value={f.tone ?? ""} onChange={set("tone")} placeholder="Grim and grounded, with room for jokes" />
          </label>
          <label className={label}>
            Character creation
            <textarea className={textarea} rows={3} value={f.char_rules ?? ""} onChange={set("char_rules")} placeholder="Level 1. Standard array or point buy. Any 2024 book." />
          </label>
          <label className={label}>
            Table rules
            <textarea className={textarea} rows={2} value={f.table_rules ?? ""} onChange={set("table_rules")} placeholder="Roll in the open. No PvP without both players agreeing." />
          </label>
          <label className={label}>
            Schedule
            <input className={input} value={f.schedule ?? ""} onChange={set("schedule")} placeholder="Every other Friday, 6–10 pm" />
          </label>
          <div className="flex flex-wrap items-center gap-3">
            <button type="button" className={button} disabled={guide.pending} onClick={() => save(guide)}>
              Save guide
            </button>
            <Status msg={guide.msg} />
            {playerGuideHref && (
              <Link href={playerGuideHref} className="ml-auto text-sm text-muted underline">
                See it as a player
              </Link>
            )}
          </div>
        </div>
      </section>

      <section id="safety" hidden={show !== "safety"} className="flex scroll-mt-20 flex-col gap-3" aria-labelledby="safety-h">
        <div>
          <h2 id="safety-h" className="text-lg font-semibold">
            Safety tools
          </h2>
          <p className="text-sm text-muted">Lines never happen in the game. Veils can happen, but off screen. Players see the list without names.</p>
        </div>
        <div className={`${card} grid gap-3 sm:grid-cols-2`}>
          <label className={label}>
            Lines
            <textarea className={textarea} rows={4} value={f.lines ?? ""} onChange={set("lines")} placeholder={"Harm to children\nSpiders, described in detail"} />
          </label>
          <label className={label}>
            Veils
            <textarea className={textarea} rows={4} value={f.veils ?? ""} onChange={set("veils")} placeholder={"Torture\nRomance beyond a kiss"} />
          </label>
          <label className={`${label} sm:col-span-2`}>
            How we pause a scene
            <textarea className={textarea} rows={2} value={f.x_card ?? ""} onChange={set("x_card")} />
          </label>
          <label className={`${label} sm:col-span-2`}>
            Check-ins
            <input className={input} value={f.check_ins ?? ""} onChange={set("check_ins")} />
          </label>
          <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
            <button type="button" className={button} disabled={safety.pending} onClick={() => save(safety)}>
              Save safety tools
            </button>
            <Status msg={safety.msg} />
          </div>
        </div>
      </section>
    </>
  );
}

function Questions({ ctx, pcs, initial, onAnswered }: { ctx: Ctx; pcs: ZeroPc[]; initial: ZeroAnswer[]; onAnswered: () => void }) {
  const [answers, setAnswers] = useState(initial);
  const used = answers.map((a) => a.summary);
  // A different starting question per PC, the same on server and browser.
  const open = QUESTIONS.map((x) => x.q).filter((q) => !used.includes(q));
  const pool = open.length ? open : QUESTIONS.map((x) => x.q);
  return (
    <section id="questions" className="flex scroll-mt-20 flex-col gap-3" aria-labelledby="questions-h">
      <div>
        <h2 id="questions-h" className="text-lg font-semibold">
          World questions
        </h2>
        <p className="text-sm text-muted">Ask each player one. Their answer becomes lore they wrote, credited to them.</p>
      </div>
      {pcs.length === 0 && <p className="text-sm text-muted">Add the player characters to the campaign first.</p>}
      <ul className="flex flex-col gap-3">
        {pcs.map((p, i) => (
          <QuestionCard key={p.id} ctx={ctx} pc={p} start={pool[(i * 7) % pool.length]} used={used} onSaved={(a) => {
              setAnswers((all) => [...all, a]);
              onAnswered();
            }}
          />
        ))}
      </ul>
      {answers.length > 0 && (
        <div className="flex flex-col gap-1">
          <h3 className="eyebrow">Answered so far</h3>
          <ul className="flex flex-col divide-y divide-border rounded-lg border border-border bg-surface" aria-label="Answers">
            {answers.map((a) => (
              <li key={a.id} className="flex min-h-11 flex-col justify-center px-3 py-2 text-sm">
                {ctx.preview ? (
                  <span className="font-medium">{a.name}</span>
                ) : (
                  <Link href={`/w/${ctx.worldId}/lore/${a.id}`} className="font-medium hover:underline">
                    {a.name}
                  </Link>
                )}
                <span className="text-xs text-muted">{a.summary}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

function QuestionCard({ ctx, pc, start, used, onSaved }: { ctx: Ctx; pc: ZeroPc; start: string; used: string[]; onSaved: (a: ZeroAnswer) => void }) {
  const [q, setQ] = useState(start);
  const [answer, setAnswer] = useState("");
  const [name, setName] = useState("");
  const [share, setShare] = useState(true);
  const s = useSave();
  return (
    <li className={`${card} flex flex-col gap-2`} data-testid="question-card">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <span className="font-semibold">
          {pc.name}
          {pc.fields.player && <span className="font-normal text-muted"> · {pc.fields.player}</span>}
        </span>
        <button type="button" className="text-sm text-muted underline" onClick={() => setQ(drawQuestion(used, Math.random, [q]))}>
          Another question
        </button>
      </div>
      <p className="text-base font-medium" data-testid="question">
        {q}
      </p>
      <textarea aria-label={`${pc.name}'s answer`} className={textarea} rows={3} value={answer} maxLength={4000} onChange={(e) => setAnswer(e.target.value)} placeholder="Write down what they say…" />
      <div className="flex flex-wrap items-center gap-3">
        <input aria-label={`Title for ${pc.name}'s answer`} className={`${input} min-w-[12rem] basis-full flex-1 sm:basis-auto sm:max-w-xs`} value={name} maxLength={200} onChange={(e) => setName(e.target.value)} placeholder="Title (optional)" />
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={share} onChange={(e) => setShare(e.target.checked)} />
          Share with players
        </label>
        <button
          type="button"
          className={buttonQuiet}
          disabled={s.pending || !answer.trim()}
          onClick={() =>
            s.run(async () => {
              const saved = ctx.preview
                ? { id: `local-${Date.now()}`, name: name.trim() || answer.split(/[.!?\n]/)[0].trim().slice(0, 60), summary: q, md: answer }
                : await ctx.actions.saveAnswer({ worldId: ctx.worldId, campaignId: ctx.campaignId, pcId: pc.id, question: q, answer, name, share });
              onSaved(saved);
              setAnswer("");
              setName("");
              setQ(drawQuestion([...used, q], Math.random, [q]));
            }, "Saved as lore.")
          }
        >
          Save answer
        </button>
        <Status msg={s.msg} />
      </div>
    </li>
  );
}

function Bonds({ ctx, pcs, onSaved }: { ctx: Ctx; pcs: ZeroPc[]; onSaved: (id: string, text: string) => void }) {
  const missing = unbonded(pcs);
  return (
    <section id="bonds" className="flex scroll-mt-20 flex-col gap-3" aria-labelledby="bonds-h">
      <div>
        <h2 id="bonds-h" className="text-lg font-semibold">
          Party bonds
        </h2>
        <p className="text-sm text-muted">Each character should know at least one other before the first scene.</p>
      </div>
      {pcs.length > 1 && (
        <p className={`text-sm ${missing.length ? "text-warn" : "text-good"}`} data-testid="bond-check">
          {missing.length ? `Not tied to anyone yet: ${missing.join(", ")}` : "Everyone knows someone in the party."}
        </p>
      )}
      <ul className="flex flex-col gap-3">
        {pcs.map((p) => (
          <BondCard key={p.id} ctx={ctx} pc={p} pcs={pcs} onSaved={onSaved} />
        ))}
      </ul>
    </section>
  );
}

function BondCard({ ctx, pc, pcs, onSaved }: { ctx: Ctx; pc: ZeroPc; pcs: ZeroPc[]; onSaved: (id: string, text: string) => void }) {
  const bonds = parseBonds(pc.fields.bonds);
  const others = pcs.filter((x) => x.id !== pc.id);
  const incoming = others.flatMap((o) => parseBonds(o.fields.bonds).filter((b) => b.id === pc.id).map((b) => ({ from: o.name, how: b.how })));
  const [to, setTo] = useState(others.find((o) => !bonds.some((b) => b.id === o.id))?.id ?? others[0]?.id ?? "");
  const [how, setHow] = useState("");
  const s = useSave();
  const save = (next: Bond[]) =>
    s.run(async () => {
      if (!ctx.preview) await ctx.actions.saveBonds({ worldId: ctx.worldId, campaignId: ctx.campaignId, id: pc.id, bonds: next });
      onSaved(pc.id, next.map((b) => `@[${b.name}](${b.id})${b.how ? ` — ${b.how}` : ""}`).join("\n"));
    });

  return (
    <li className={`${card} flex flex-col gap-2`} data-testid="bond-card" aria-label={`${pc.name} bonds`}>
      <span className="font-semibold">{pc.name}</span>
      {bonds.length + incoming.length === 0 && <p className="text-sm text-muted">No bonds yet.</p>}
      <ul className="flex flex-col gap-1 text-sm">
        {bonds.map((b, i) => (
          <li key={`${b.id}-${i}`} className="flex items-baseline gap-2">
            <span className="min-w-0 flex-1">
              Knows <span className="font-medium">{b.name}</span>
              {b.how && <span className="text-muted">: {b.how}</span>}
            </span>
            <button type="button" className="text-xs text-muted underline" onClick={() => save(bonds.filter((_, j) => j !== i))}>
              Remove
            </button>
          </li>
        ))}
        {incoming.map((b, i) => (
          <li key={`in-${i}`} className="text-muted">
            {b.from} knows them{b.how ? `: ${b.how}` : ""}
          </li>
        ))}
      </ul>
      {others.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <select aria-label={`Who ${pc.name} knows`} className={`${select} w-auto`} value={to} onChange={(e) => setTo(e.target.value)}>
            {others.map((o) => (
              <option key={o.id} value={o.id}>
                {o.name}
              </option>
            ))}
          </select>
          <input aria-label={`How ${pc.name} knows them`} className={`${input} min-w-0 flex-1`} value={how} maxLength={300} onChange={(e) => setHow(e.target.value)} placeholder="Grew up on the same street" />
          <button
            type="button"
            className={buttonQuiet}
            disabled={s.pending || !to}
            onClick={() => {
              const other = others.find((o) => o.id === to);
              if (!other) return;
              save([...bonds, { id: other.id, name: other.name, how: how.trim() }]);
              setHow("");
            }}
          >
            Add bond
          </button>
        </div>
      )}
      <Status msg={s.msg} />
    </li>
  );
}

function Backstories({ ctx, pcs, onSaved }: { ctx: Ctx; pcs: ZeroPc[]; onSaved: (id: string, values: Record<string, string>) => void }) {
  return (
    <section id="backstories" className="flex scroll-mt-20 flex-col gap-3" aria-labelledby="backstories-h">
      <div>
        <h2 id="backstories-h" className="text-lg font-semibold">
          Backstories
        </h2>
        <p className="text-sm text-muted">Goals, fears and ties feed your prep. Hooks and secrets stay with you.</p>
      </div>
      <ul className="flex flex-col gap-3">
        {pcs.map((p) => (
          <IntakeCard key={p.id} ctx={ctx} pc={p} onSaved={onSaved} />
        ))}
      </ul>
    </section>
  );
}

function IntakeCard({ ctx, pc, onSaved }: { ctx: Ctx; pc: ZeroPc; onSaved: (id: string, values: Record<string, string>) => void }) {
  const [v, setV] = useState<Record<string, string>>(Object.fromEntries(INTAKE.map((f) => [f.key, pc.fields[f.key] ?? ""])));
  const s = useSave();
  const done = intakeDone(v);
  return (
    <li className={`${card} flex flex-col gap-3`}>
      <details open={done < INTAKE.length}>
        <summary className="flex cursor-pointer items-center gap-2">
          <span className="font-semibold">{pc.name}</span>
          <span className={`rounded-full border px-2 py-0.5 text-xs ${done === INTAKE.length ? "border-good text-good" : "border-border text-muted"}`} data-testid="intake-count">
            {done}/{INTAKE.length}
          </span>
        </summary>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          {INTAKE.map((f) => (
            <label key={f.key} className={`${label} ${"dm" in f && f.dm ? "rounded-md bg-dm-only-soft p-2" : ""}`}>
              <span>
                {f.label}
                {"dm" in f && f.dm && <span className="ml-1 text-xs font-normal text-dm-only">DM only</span>}
              </span>
              <textarea aria-label={`${pc.name}: ${f.label}`} className={textarea} rows={2} value={v[f.key]} maxLength={4000} placeholder={f.hint} onChange={(e) => setV((all) => ({ ...all, [f.key]: e.target.value }))} />
            </label>
          ))}
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <button
            type="button"
            className={buttonQuiet}
            disabled={s.pending}
            onClick={() =>
              s.run(async () => {
                if (!ctx.preview) await ctx.actions.savePcFields({ worldId: ctx.worldId, campaignId: ctx.campaignId, id: pc.id, values: v });
                onSaved(pc.id, v);
              })
            }
          >
            Save {pc.name}
          </button>
          <Status msg={s.msg} />
        </div>
      </details>
    </li>
  );
}
