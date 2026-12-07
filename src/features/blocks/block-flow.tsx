"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { button, buttonQuiet, input, textarea } from "@/components/ui/styles";
import { createGuided } from "@/features/create/actions";
import { PREVIEW_KEY } from "./blocks-shelf";
import { BLOCK_JOBS, BLOCK_TYPE_KEY, blockType, blockVariant, fieldApplies, questionKey, SHARED_FIELDS, sortedTypes, type BlockCard } from "./catalog";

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
export function BlockFlow({ worldId, shelfHref, start, preview = false }: { worldId: string; shelfHref: string; start?: BlockStart; preview?: boolean }) {
  const router = useRouter();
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

  async function save() {
    if (!t || !vr || !job) return;
    setSaving(true);
    setError("");
    const label = name.trim() || `${t.label}: ${vr.label}`;
    // Only this variant's answers and the shared fields that apply; answers left from another variant are dropped.
    const allowed = new Set([...vr.questions.map((x) => questionKey(type, variant, x.key)), ...SHARED_FIELDS.filter((f) => fieldApplies(f, { block_type: type, variant })).map((f) => f.key)]);
    const values = { ...Object.fromEntries(Object.entries(fields).filter(([k, val]) => allowed.has(k) && val.trim())), block_type: type, variant, job };
    if (preview) {
      const card: BlockCard = { id: `preview-${crypto.randomUUID()}`, name: label, summary: summary.trim(), type, variant, job, source: "world" };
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
            router.push(shelfHref);
          }} className="min-h-9 shrink-0 rounded-md px-2.5 text-sm text-muted hover:bg-surface-2 hover:text-text">
          Cancel
        </button>
      </div>

      <div className="flex min-h-[22rem] flex-col gap-4 px-4 py-5 sm:px-6">
        {step === 0 && (
          <>
            <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">What kind of block?</h1>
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
            <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">What kind of {t.label.toLowerCase()}?</h1>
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
            <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">What&apos;s its job in the session?</h1>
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
              <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">Fill in what you know. Skip anything.</h1>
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
              {vr.questions.map((x) => {
                const k = questionKey(t.key, vr.key, x.key);
                return (
                  <label key={k} className="flex flex-col gap-1 text-sm font-medium">
                    {x.label}
                    <textarea rows={2} value={fields[k] ?? ""} onChange={(e) => set(k, e.target.value)} placeholder={x.hint} className={textarea} />
                  </label>
                );
              })}
            </fieldset>
            {SHARED_FIELDS.filter((f) => UP_FRONT.has(f.key)).map((f) => (
              <label key={f.key} className="flex flex-col gap-1 text-sm font-medium">
                {f.label}
                <input value={fields[f.key] ?? ""} onChange={(e) => set(f.key, e.target.value)} placeholder={f.hint} className={input} />
              </label>
            ))}
            <details className="rounded-lg border border-border p-3" open={SHARED_FIELDS.some((f) => !UP_FRONT.has(f.key) && fields[f.key])}>
              <summary className="cursor-pointer text-sm font-semibold">Deepen now (optional)</summary>
              <div className="mt-3 flex flex-col gap-3">
                {SHARED_FIELDS.filter((f) => !UP_FRONT.has(f.key) && f.kind !== "link" && fieldApplies(f, { block_type: type, variant })).map((f) => (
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
            <div className="flex flex-wrap justify-between gap-2">
              <button type="button" onClick={() => setStep(2)} className={buttonQuiet}>
                Back
              </button>
              <button type="submit" disabled={saving} className={button}>
                {saving ? "Saving…" : "Save block"}
              </button>
            </div>
          </form>
        )}
      </div>
    </section>
  );
}
