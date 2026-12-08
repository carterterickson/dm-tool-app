"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState, useSyncExternalStore, useTransition } from "react";
import { Dialog } from "@/components/ui/dialog";
import { button, buttonQuiet, textarea } from "@/components/ui/styles";
import type { GenerationStatus } from "@/lib/supabase/types-models";
import { TRIPO_PRESETS, type TripoPreset } from "./tripo-prompt";
import { disconnectTripo, generateWithTripo, pollTripo, pickTripoTry } from "./tripo-actions";
import type { TripoAccount, TripoTry } from "./tripo/data";

export const PRESET_KEYS = Object.keys(TRIPO_PRESETS) as TripoPreset[];
const ACTIVE: GenerationStatus[] = ["sending", "queued", "running", "saving"];
export const isActive = (s: GenerationStatus) => ACTIVE.includes(s);

/** Local time, set after the page loads so server and browser agree. */
const noSubscribe = () => () => {};
export function When({ iso }: { iso: string }) {
  const text = useSyncExternalStore(
    noSubscribe,
    () => new Date(iso).toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }),
    () => iso.slice(0, 16).replace("T", " "),
  );
  return <time dateTime={iso}>{text}</time>;
}

/** While Tripo works on anything in this world, ask every 5 seconds and refresh the page on change. */
export function useTripoPoll(worldId: string, running: boolean) {
  const router = useRouter();
  const [error, setError] = useState("");
  // Null until the first answer: an empty first answer (every try already finished or failed)
  // must still refresh the page, or it keeps showing "Waiting its turn".
  const last = useRef<string | null>(null);
  useEffect(() => {
    if (!running) return;
    let live = true;
    const tick = async () => {
      const r = await pollTripo({ worldId }).catch(() => null);
      if (!live || !r) return;
      if (!r.ok) return setError(r.error);
      setError("");
      const sig = r.active.map((g) => `${g.id}:${g.status}:${g.progress}`).join("|");
      if (sig !== last.current) {
        last.current = sig;
        router.refresh();
      }
    };
    const t = setInterval(tick, 5000);
    tick();
    return () => {
      live = false;
      clearInterval(t);
    };
  }, [worldId, running, router]);
  return error;
}

/** "Connect Tripo" or "Connected · Disconnect", for the DM only. */
export function TripoConnect({ account, compact = false }: { account: TripoAccount; compact?: boolean }) {
  const path = usePathname();
  const router = useRouter();
  const [pending, start] = useTransition();
  if (!account.ready) return <p className="text-sm text-muted">Tripo isn’t set up on the server yet.</p>;
  if (!account.connected)
    return (
      <a href={`/api/tripo/connect?next=${encodeURIComponent(path)}`} className={compact ? buttonQuiet : button}>
        Connect Tripo
      </a>
    );
  return (
    <span className="inline-flex flex-wrap items-center gap-2 text-sm text-muted">
      <span>Tripo connected</span>
      <button type="button" disabled={pending} className="text-accent hover:underline" onClick={() => start(async () => (await disconnectTripo(), router.refresh()))}>
        Disconnect
      </button>
    </span>
  );
}

/** Draft / Good / Best, with the credits on each. Three options, so a segmented control. */
export function PresetPicker({ value, onChange, label = "Quality" }: { value: TripoPreset; onChange: (p: TripoPreset) => void; label?: string }) {
  const name = useId();
  return (
    <fieldset className="flex flex-col gap-1">
      <legend className="mb-1 text-sm font-medium">{label}</legend>
      <div className="grid grid-cols-3 gap-1.5">
        {PRESET_KEYS.map((k) => {
          const p = TRIPO_PRESETS[k];
          const on = value === k;
          return (
            <label key={k} className={`flex min-h-11 cursor-pointer flex-col items-center justify-center rounded-md border px-2 py-1.5 text-center text-sm ${on ? "border-accent bg-accent-soft text-accent" : "border-border bg-surface hover:bg-surface-2"}`}>
              <input type="radio" name={name} value={k} checked={on} onChange={() => onChange(k)} className="sr-only" />
              <span className="font-semibold">{p.label}</span>
              <span className="text-xs tabular-nums">{p.credits} credits</span>
            </label>
          );
        })}
      </div>
      <p className="text-xs text-muted">{TRIPO_PRESETS[value].hint}</p>
    </fieldset>
  );
}

/** The request page's button and its confirm step (pick: three presets, prompt folded). */
export function GenerateButton({ requestId, account, prompt, hasHidden, hasPortrait, busy, again }: { requestId: string; account: TripoAccount; prompt: string; hasHidden: boolean; hasPortrait: boolean; busy: boolean; again: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [preset, setPreset] = useState<TripoPreset>("good");
  const [text, setText] = useState(prompt);
  const [words, setWords] = useState(!hasPortrait);
  const [hidden, setHidden] = useState(false);
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const promptId = useId();
  if (!account.ready || !account.connected) return <TripoConnect account={account} />;
  const cost = TRIPO_PRESETS[preset].credits;
  const go = () =>
    start(async () => {
      setError("");
      const r = await generateWithTripo({ requestId, preset, source: words ? "text" : "image", prompt: text === prompt ? undefined : text, includeHidden: hidden });
      if (!r.ok) return setError(r.error);
      setOpen(false);
      router.refresh();
    });
  return (
    <>
      <button type="button" className={button} disabled={busy} onClick={() => setOpen(true)}>
        {busy ? "Tripo is working…" : again ? "Generate again with Tripo" : "Generate with Tripo"}
      </button>
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title="Generate with Tripo"
        footer={
          <>
            <button type="button" className={buttonQuiet} onClick={() => setOpen(false)}>
              Cancel
            </button>
            <button type="button" className={button} disabled={pending || !text.trim()} onClick={go}>
              {pending ? "Sending…" : `Generate · ${cost} credits`}
            </button>
          </>
        }
      >
        <div className="flex w-full flex-col gap-4 sm:w-[30rem]">
          <PresetPicker value={preset} onChange={setPreset} />
          <p className="text-sm">{words ? "Tripo builds it from the words below." : "Tripo builds it from the entry’s portrait. To use words instead, open the prompt below."}</p>
          <details className="rounded-md border border-border">
            <summary className="cursor-pointer px-3 py-2 text-sm font-medium">See or edit the prompt</summary>
            <div className="flex flex-col gap-3 px-3 pb-3">
              <label htmlFor={promptId} className="text-sm font-medium">
                What Tripo is told
              </label>
              <textarea id={promptId} rows={7} maxLength={1024} className={textarea} value={text} onChange={(e) => setText(e.target.value)} />
              <span className="text-xs text-muted tabular-nums">{text.length} / 1024</span>
              {hasPortrait && (
                <label className="flex min-h-11 items-center gap-2 text-sm">
                  <input type="checkbox" checked={words} onChange={(e) => setWords(e.target.checked)} className="size-4" /> Use words instead of the portrait
                </label>
              )}
              {hasHidden && (
                <label className="flex min-h-11 items-center gap-2 text-sm">
                  <input type="checkbox" checked={hidden} onChange={(e) => setHidden(e.target.checked)} className="size-4" /> Include hidden details (only Tripo sees them)
                </label>
              )}
            </div>
          </details>
          <p className="text-xs text-muted">Used this month: {account.monthCredits.toLocaleString()} credits. Tripo doesn’t charge for failed tries.</p>
          {error && (
            <p role="alert" className="text-sm text-bad">
              {error}
            </p>
          )}
        </div>
      </Dialog>
    </>
  );
}

const STATUS: Record<GenerationStatus, { label: string; tone: string }> = {
  sending: { label: "Waiting its turn", tone: "text-muted" },
  queued: { label: "Queued at Tripo", tone: "text-muted" },
  running: { label: "Tripo is building", tone: "text-accent" },
  saving: { label: "Saving to Assets", tone: "text-accent" },
  done: { label: "Done", tone: "text-good" },
  failed: { label: "Failed", tone: "text-bad" },
  cancelled: { label: "Cancelled", tone: "text-muted" },
  expired: { label: "Expired", tone: "text-muted" },
};

function credits(t: TripoTry) {
  if (t.credits_used != null) return `${Number(t.credits_used)} credits`;
  return isActive(t.status) ? `about ${Number(t.credits_estimate)} credits` : "0 credits";
}

/** One line of the log: when, preset, cost, status, Tripo's task id and the result. */
export function TryRow({ t, showName = false, onUse }: { t: TripoTry; showName?: boolean; onUse?: () => void }) {
  const s = STATUS[t.status];
  return (
    <li className="flex items-start gap-3 border-t border-border px-3 py-2.5 first:border-t-0">
      {t.renderUrl ? (
        // eslint-disable-next-line @next/next/no-img-element -- signed URL
        <img src={t.renderUrl} alt="" className="size-12 shrink-0 rounded object-cover" />
      ) : (
        <span aria-hidden="true" className={`flex size-12 shrink-0 items-center justify-center rounded bg-surface-2 text-muted ${t.status === "failed" ? "opacity-60" : ""}`}>
          ◇
        </span>
      )}
      <div className="flex min-w-0 flex-1 flex-col gap-0.5 text-sm">
        <div className="flex flex-wrap items-baseline gap-x-2">
          {showName && <span className="font-semibold">{t.requestName}</span>}
          <span className="font-medium">
            <When iso={t.created_at} /> · {TRIPO_PRESETS[t.preset].label}
          </span>
          <span className={`font-semibold ${s.tone}`}>{s.label}</span>
          {t.inUse && <span className="rounded-full bg-good/15 px-2 text-xs font-semibold text-good">In use</span>}
        </div>
        <span className="text-xs text-muted">
          {credits(t)} · {t.source === "image" ? "from the portrait" : "from words"} · {t.created_by_name}
          {t.task_id && (
            <>
              {" · task "}
              <code className="select-all">{t.task_id}</code>
            </>
          )}
        </span>
        {isActive(t.status) && t.status !== "sending" && (
          <span className="mt-1 h-1.5 w-full max-w-xs overflow-hidden rounded-full bg-surface-2" role="progressbar" aria-label="Progress" aria-valuenow={t.progress} aria-valuemin={0} aria-valuemax={100}>
            <span className="block h-full bg-accent" style={{ width: `${Math.max(4, t.progress)}%` }} />
          </span>
        )}
        {t.error && <span className="text-xs text-bad">{t.error}</span>}
      </div>
      {t.status === "done" && !t.inUse && t.model_asset_id && onUse && (
        <button type="button" className={buttonQuiet} onClick={onUse}>
          Use this one
        </button>
      )}
    </li>
  );
}

/** The request page's Tripo history (pick 5 C: here, plus the full log). */
export function TripoHistory({ worldId, tries }: { worldId: string; tries: TripoTry[] }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  const pollError = useTripoPoll(worldId, tries.some((t) => isActive(t.status)));
  if (!tries.length) return null;
  return (
    <section aria-label="Tripo history" className="flex flex-col gap-2">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-base font-semibold">Tripo history</h2>
        <Link href={`/w/${worldId}/assets/models/tripo`} className="text-sm text-accent hover:underline">
          Full log
        </Link>
      </div>
      <ol aria-busy={pending} className="flex flex-col overflow-hidden rounded-lg border border-border bg-surface">
        {tries.map((t) => (
          <TryRow
            key={t.id}
            t={t}
            onUse={() =>
              start(async () => {
                try {
                  await pickTripoTry({ id: t.id });
                  router.refresh();
                } catch (e) {
                  setError(e instanceof Error ? e.message : "Couldn't use that one.");
                }
              })
            }
          />
        ))}
      </ol>
      {(error || pollError) && (
        <p role="alert" className="text-sm text-bad">
          {error || pollError}
        </p>
      )}
    </section>
  );
}

/** Says how the Tripo sign-in went, after Tripo sends the DM back. */
export function TripoNotice() {
  const search = useSyncExternalStore(noSubscribe, () => window.location.search, () => "");
  const p = new URLSearchParams(search);
  const msg = p.get("tripo") === "connected" ? { ok: true, text: "Tripo is connected. The Generate button spends your Studio plan credits." } : p.get("tripo_error") ? { ok: false, text: p.get("tripo_error")! } : null;
  if (!msg) return null;
  return (
    <p role={msg.ok ? "status" : "alert"} className={`rounded-md border px-3 py-2 text-sm ${msg.ok ? "border-good/40 bg-good/10" : "border-bad/40 bg-bad/10 text-bad"}`}>
      {msg.text}
    </p>
  );
}
