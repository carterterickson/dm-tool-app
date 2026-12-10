"use client";

import { useRouter } from "next/navigation";
import { useId, useState, useTransition } from "react";
import { button, buttonQuiet, input, textarea } from "@/components/ui/styles";
import { createGuided } from "@/features/create/actions";
import { useFieldAi } from "@/features/ai/field-ai";
import { suggestFields, type FieldSuggestInput } from "@/features/ai/field-suggest";
import { QuillIcon } from "@/features/create/rollers";
import { PREVIEW_KEY } from "./blocks-shelf";
import { BLOCK_JOBS, BLOCK_TYPE_KEY, blockType, blockVariant, blockMissing, fieldApplies, questionKey, SHARED_FIELDS, sortedTypes, type BlockCard } from "./catalog";

const STEPS = ["Type", "Variant", "Job", "Details"];

export type BlockStart = {
  type?: string;
  variant?: string;
  job?: string;
  name?: string;
  summary?: string;
  fields?: Record<string, string>;
  /** The Inbox idea this block grew from: filed (and its words kept in DM notes) when the block saves. */
  from?: string;
};

/** Shared fields asked up front; the rest sit under "Deepen now". */
const UP_FRONT = new Set(["goal", "tension"]);

/**
 * Make a block: pick the type (a sorted list you can scroll or type into), then the variant,
 * then the job, then answer the variant's own questions. A starter block skips to Details.
 */
export function BlockFlow({
  worldId,
  shelfHref,
  start,
  preview = false,
  onSaved,
  onCancel,
}: {
  worldId: string;
  shelfHref: string;
  start?: BlockStart;
  preview?: boolean;
  /** Inline use (Prep's Plan tonight): hand the saved block back instead of going to the shelf. */
  onSaved?: (b: BlockCard, fields: Record<string, string>) => void;
  onCancel?: () => void;
}) {
  const router = useRouter();
  const inline = !!onSaved;
  const H = inline ? "h3" : "h1";
  const head = inline ? "text-lg font-semibold tracking-tight" : "text-xl font-semibold tracking-tight sm:text-2xl";
  const ready = Boolean(start?.type && start.variant && start.job);
  const [step, setStep] = useState(ready ? 3 : 0);
  const [type, setType] = useState(start?.type ?? "");
  const [variant, setVariant] = useState(start?.variant ?? "");
  const [job, setJob] = useState(start?.job ?? "");
  const [name, setName] = useState(start?.name ?? "");
  const [summary, setSummary] = useState(start?.summary ?? "");
  const [fields, setFields] = useState<Record<string, string>>(start?.fields ?? {});
  const [q, setQ] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  // Next keeps a visited page's state when you come back to it, so a saved block would
  // still be sitting here (and "Saving…") next time. Start over after every save (note #307).
  const reset = () => {
    setStep(ready ? 3 : 0);
    setType(start?.type ?? "");
    setVariant(start?.variant ?? "");
    setJob(start?.job ?? "");
    setName(start?.name ?? "");
    setSummary(start?.summary ?? "");
    setFields(start?.fields ?? {});
    setQ("");
    setSaving(false);
    setError("");
  };

  const t = blockType(type);
  const vr = blockVariant(type, variant);
  const groups = sortedTypes(q);
  const firstMatch = groups[0]?.types[0];

  const pickType = (k: string) => {
    if (k !== type) setVariant("");
    setType(k);
    setStep(1);
  };
  const set = (k: string, val: string) => setFields((f) => ({ ...f, [k]: val }));
  const [filling, startFill] = useTransition();
  const [fillNote, setFillNote] = useState("");

  /** What the DM has written on this block so far, for the AI (every answer by its question). */
  const aiBase = (skip?: string): Omit<FieldSuggestInput, "ask" | "count" | "previous"> => {
    const jb = BLOCK_JOBS.find((j) => j.key === job);
    const known: Record<string, string> = {};
    if (t) known["Block type"] = `${t.label}: ${t.blurb}`;
    if (vr) known["Variant"] = `${vr.label}: ${vr.blurb}`;
    if (jb) known["Its job in the session"] = `${jb.label}: ${jb.blurb}`;
    for (const x of vr?.questions ?? []) {
      const k = questionKey(type, variant, x.key);
      if (k !== skip && fields[k]?.trim()) known[x.label] = fields[k].slice(0, 2000);
    }
    for (const f of SHARED_FIELDS) if (!f.hidden && f.key !== skip && f.kind !== "link" && fields[f.key]?.trim()) known[f.label] = fields[f.key].slice(0, 2000);
    return { worldId, kind: t && vr ? `Block (a reusable scene piece): ${t.label}, ${vr.label}` : "Block", name, summary, known };
  };

  /** Fill every empty question in one go (one answer each). */
  const fillEmpty = () => {
    if (!t || !vr) return;
    const empty = vr.questions.filter((x) => !fields[questionKey(type, variant, x.key)]?.trim());
    if (!empty.length) return setFillNote("Every question already has an answer.");
    setFillNote("");
    startFill(async () => {
      const r = await suggestFields({
        ...aiBase(),
        ask: empty.map((x) => ({ key: questionKey(type, variant, x.key), label: x.label, hint: x.hint ?? "", long: true })),
        count: 1,
      }).catch(() => ({ ok: false as const, error: "Couldn't reach the AI. Try again." }));
      if (!r.ok) return setFillNote(r.error);
      setFields((f) => {
        const next = { ...f };
        for (const [k, opts] of Object.entries(r.options)) if (!next[k]?.trim() && opts[0]) next[k] = opts[0];
        return next;
      });
      setFillNote(`AI filled ${Object.keys(r.options).length} of ${empty.length}. Change anything; nothing is kept until you save.`);
    });
  };

  // Enough to run from (Carter's #450): a name and at least MIN_ANSWERS answers (the summary counts), so an empty block can't be saved.
  const answered = vr
    ? [...vr.questions.map((x) => fields[questionKey(type, variant, x.key)]), ...SHARED_FIELDS.filter((f) => f.kind !== "link" && fieldApplies(f, { block_type: type, variant })).map((f) => fields[f.key]), summary].filter((v) => v?.trim()).length
    : 0;
  const missing = blockMissing(name, answered);

  async function save() {
    if (!t || !vr || !job || missing) return;
    setSaving(true);
    setError("");
    const label = name.trim() || `${t.label}: ${vr.label}`;
    // Only this variant's answers and the shared fields that apply; answers left from another variant are dropped.
    const allowed = new Set([...vr.questions.map((x) => questionKey(type, variant, x.key)), ...SHARED_FIELDS.filter((f) => fieldApplies(f, { block_type: type, variant })).map((f) => f.key)]);
    const values = { ...Object.fromEntries(Object.entries(fields).filter(([k, val]) => allowed.has(k) && val.trim())), block_type: type, variant, job };
    if (preview) {
      const card: BlockCard = { id: `preview-${crypto.randomUUID()}`, name: label, summary: summary.trim(), type, variant, job, source: "world" };
      if (onSaved) {
        reset();
        return onSaved(card, values);
      }
      try {
        const prev = JSON.parse(sessionStorage.getItem(PREVIEW_KEY) ?? "[]") as BlockCard[];
        sessionStorage.setItem(PREVIEW_KEY, JSON.stringify([card, ...prev]));
      } catch {}
      reset();
      router.push(`${shelfHref}?saved=${encodeURIComponent(label)}`);
      return;
    }
    const res = await createGuided({ worldId, type: BLOCK_TYPE_KEY, name: label, summary: summary.trim(), status: "ready", fields: values, ...(start?.from ? { from: start.from } : {}) });
    if (!res.ok) {
      setSaving(false);
      setError(res.error);
      return;
    }
    reset();
    if (onSaved) return onSaved({ id: res.id, name: res.name, summary: summary.trim(), type, variant, job, source: "world" }, values);
    router.push(`${shelfHref}?saved=${encodeURIComponent(res.name)}`);
  }

  const option = (active: boolean) =>
    `flex min-h-14 w-full items-start gap-3 rounded-lg border px-3 py-2.5 text-left transition ${active ? "border-accent bg-accent-soft" : "border-border bg-surface hover:bg-surface-2"}`;

  return (
    <section className="flex flex-col rounded-xl border border-border bg-surface" aria-label="Make a block">
      <div className="flex items-center gap-3 border-b border-border px-4 py-3">
        <ol className="flex min-w-0 flex-1 items-center gap-1 sm:gap-1.5" aria-label="Steps">
          {STEPS.map((s, i) => (
            <li key={s} aria-current={i === step ? "step" : undefined} className={`flex items-center gap-1.5 text-xs font-semibold ${i === step ? "text-text" : "text-muted"}`}>
              {i > 0 && <span aria-hidden className="h-px w-2 bg-border sm:w-3" />}
              <button
                type="button"
                disabled={i > step || (i === 1 && !t) || (i === 2 && !vr) || (i === 3 && !job)}
                onClick={() => setStep(i)}
                className="flex items-center gap-1.5 disabled:cursor-default"
              >
                <span aria-hidden className={`grid size-6 place-items-center rounded-full text-[11px] ${i === step ? "bg-accent text-accent-text" : i < step ? "bg-accent-soft text-accent" : "bg-surface-2"}`}>
                  {i + 1}
                </span>
                <span className={i === step ? "" : "max-sm:sr-only"}>{s}</span>
              </button>
            </li>
          ))}
        </ol>
        <button
          type="button"
          onClick={() => {
            reset();
            if (onCancel) onCancel();
            else router.push(shelfHref);
          }} className="min-h-9 shrink-0 rounded-md px-2.5 text-sm text-muted hover:bg-surface-2 hover:text-text">
          Cancel
        </button>
      </div>

      <div className={`flex flex-col gap-4 px-4 ${inline ? "py-4" : "min-h-[22rem] py-5 sm:px-6"}`}>
        {step === 0 && (
          <>
            <H className={head}>What kind of block?</H>
            <input
              autoFocus
              value={q}
              onChange={(e) => setQ(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && firstMatch) {
                  e.preventDefault();
                  pickType(firstMatch.key);
                }
              }}
              aria-label="Type to find a block type"
              placeholder="Type to find one, or pick from the list"
              className={input}
            />
            {groups.length === 0 && <p className="text-sm text-muted">No type matches “{q}”.</p>}
            <div className="flex flex-col gap-4">
              {groups.map((g) => (
                <div key={g.group} role="group" aria-label={g.group} className="flex flex-col gap-2">
                  <h2 className="text-xs font-semibold tracking-wide text-muted uppercase">{g.group}</h2>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {g.types.map((x) => (
                      <button key={x.key} type="button" onClick={() => pickType(x.key)} className={option(type === x.key)}>
                        <span aria-hidden className="grid size-8 shrink-0 place-items-center rounded-lg bg-accent-soft text-[11px] font-semibold text-accent">
                          {x.badge}
                        </span>
                        <span className="flex flex-col">
                          <span className="font-semibold">{x.label}</span>
                          <span className="text-sm text-muted">{x.blurb}</span>
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </>
        )}

        {step === 1 && t && (
          <>
            <H className={head}>What kind of {t.label.toLowerCase()}?</H>
            <p className="text-sm text-muted">This picks the questions you&apos;ll answer next.</p>
            <div className="grid gap-2 sm:grid-cols-2">
              {t.variants.map((x) => (
                <button
                  key={x.key}
                  type="button"
                  onClick={() => {
                    setVariant(x.key);
                    setStep(2);
                  }}
                  className={option(variant === x.key)}
                >
                  <span className="flex flex-col">
                    <span className="font-semibold">{x.label}</span>
                    <span className="text-sm text-muted">{x.blurb}</span>
                  </span>
                </button>
              ))}
            </div>
          </>
        )}

        {step === 2 && t && vr && (
          <>
            <H className={head}>What&apos;s its job in the session?</H>
            <div className="grid gap-2 sm:grid-cols-2">
              {BLOCK_JOBS.map((j) => (
                <button
                  key={j.key}
                  type="button"
                  onClick={() => {
                    setJob(j.key);
                    setStep(3);
                  }}
                  className={option(job === j.key)}
                >
                  <span className="flex flex-col">
                    <span className="font-semibold">{j.label}</span>
                    <span className="text-sm text-muted">{j.blurb}</span>
                  </span>
                </button>
              ))}
            </div>
          </>
        )}

        {step === 3 && t && vr && (
          <form
            className="flex flex-col gap-4"
            onSubmit={(e) => {
              e.preventDefault();
              void save();
            }}
          >
            <div className="flex flex-col gap-1">
              <p className="text-sm text-muted">
                {t.label} · {vr.label} · {BLOCK_JOBS.find((j) => j.key === job)?.label}
              </p>
              <H className={head}>Fill in what you know. Skip anything.</H>
            </div>
            <label className="flex flex-col gap-1 text-sm font-medium">
              Name
              <input value={name} onChange={(e) => setName(e.target.value)} placeholder={`${t.label}: ${vr.label}`} className={input} />
            </label>
            <label className="flex flex-col gap-1 text-sm font-medium">
              One line
              <input value={summary} onChange={(e) => setSummary(e.target.value)} placeholder="The block in one line" className={input} />
            </label>
            <fieldset className="flex flex-col gap-3 rounded-lg border border-border p-3">
              <legend className="px-1 text-sm font-semibold">
                {t.label}: {vr.label.toLowerCase()}
              </legend>
              <div className="flex flex-col gap-1">
                <button
                  type="button"
                  onClick={fillEmpty}
                  disabled={filling}
                  aria-busy={filling}
                  className="inline-flex min-h-9 items-center gap-1.5 self-start rounded-md px-2 text-sm font-medium text-accent hover:bg-surface-2 disabled:opacity-60"
                >
                  <QuillIcon size={14} className={filling ? "animate-pulse" : ""} />
                  {filling ? "Thinking… (about 15 seconds)" : "Suggest answers for the empty questions"}
                </button>
                {fillNote && (
                  <p role="status" className="text-xs text-muted">
                    {fillNote}
                  </p>
                )}
              </div>
              {vr.questions.map((x) => {
                const k = questionKey(t.key, vr.key, x.key);
                return (
                  <Question
                    key={k}
                    label={x.label}
                    hint={x.hint ?? ""}
                    value={fields[k] ?? ""}
                    onChange={(val) => set(k, val)}
                    ai={() => ({ ...aiBase(k), ask: [{ key: k, label: x.label, hint: x.hint ?? "", long: true }] })}
                  />
                );
              })}
            </fieldset>
            {SHARED_FIELDS.filter((f) => UP_FRONT.has(f.key)).map((f) => (
              <label key={f.key} className="flex flex-col gap-1 text-sm font-medium">
                {f.label}
                <input value={fields[f.key] ?? ""} onChange={(e) => set(f.key, e.target.value)} placeholder={f.hint} className={input} />
              </label>
            ))}
            <details className="rounded-lg border border-border p-3" open={SHARED_FIELDS.some((f) => !f.hidden && !UP_FRONT.has(f.key) && fields[f.key])}>
              <summary className="cursor-pointer text-sm font-semibold">Deepen now (optional)</summary>
              <div className="mt-3 flex flex-col gap-3">
                {SHARED_FIELDS.filter((f) => !f.hidden && !UP_FRONT.has(f.key) && f.kind !== "link" && fieldApplies(f, { block_type: type, variant })).map((f) => (
                  <label key={f.key} className="flex flex-col gap-1 text-sm font-medium">
                    {f.label}
                    {f.kind === "long" ? (
                      <textarea rows={3} value={fields[f.key] ?? ""} onChange={(e) => set(f.key, e.target.value)} placeholder={f.hint} className={textarea} />
                    ) : f.kind === "select" ? (
                      <select value={fields[f.key] ?? ""} onChange={(e) => set(f.key, e.target.value)} className={input}>
                        <option value="">None</option>
                        {f.options?.map((o) => (
                          <option key={o} value={o}>
                            {o.charAt(0).toUpperCase() + o.slice(1)}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <input value={fields[f.key] ?? ""} onChange={(e) => set(f.key, e.target.value)} placeholder={f.hint} className={input} />
                    )}
                  </label>
                ))}
              </div>
            </details>
            {error && (
              <p role="alert" className="text-sm text-bad">
                {error}
              </p>
            )}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <button type="button" onClick={() => setStep(2)} className={buttonQuiet}>
                Back
              </button>
              <span className="ml-auto flex flex-wrap items-center justify-end gap-2">
                {missing && (
                  <span id="block-missing" className="text-xs text-muted">
                    {missing}
                  </span>
                )}
                <button type="submit" disabled={saving || !!missing} aria-describedby={missing ? "block-missing" : undefined} className={button}>
                  {saving ? "Saving…" : "Save block"}
                </button>
              </span>
            </div>
          </form>
        )}
      </div>
    </section>
  );
}

/** One variant question, with its own AI quill (three options for just this answer). */
function Question({ label, hint, value, onChange, ai }: { label: string; hint: string; value: string; onChange: (v: string) => void; ai: () => Omit<FieldSuggestInput, "count" | "previous"> }) {
  const help = useFieldAi({ label, input: ai, onPick: onChange });
  const id = useId();
  return (
    <div className="flex flex-col gap-1 text-sm font-medium">
      <span className="flex items-center justify-between gap-2">
        <label htmlFor={id}>{label}</label>
        {help.icon}
      </span>
      <textarea id={id} rows={2} value={value} onChange={(e) => onChange(e.target.value)} placeholder={hint} className={textarea} />
      {help.list}
    </div>
  );
}
