"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState, useSyncExternalStore, useTransition } from "react";
import { Dialog } from "@/components/ui/dialog";
import { button, buttonQuiet, textarea } from "@/components/ui/styles";
import type { GenerationStatus } from "@/lib/supabase/types-models";
import { TRIPO_PRESETS, type TripoPreset } from "./tripo-prompt";
import { disconnectRapid, disconnectTripo, generateWithTripo, pollTripo, pickTripoTry } from "./tripo-actions";
import { defaultPreset, presetInfo, presetKeys, SERVICE_LABEL, serviceOf, type AnyPreset, type Service } from "./services";
import type { ModelKind } from "./catalog";
import { paintConcept } from "./concept-actions";
import type { PaintState, TripoAccount, TripoPicturePreview, TripoTry } from "./tripo/data";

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

const isConnected = (account: TripoAccount, s: Service) => (s === "rapid" ? account.rapid.connected : account.connected);

/** "Connect Tripo" / "Connect Rapid Assets", or "Connected · Disconnect", for the DM only. */
export function TripoConnect({ account, compact = false, service = "tripo" }: { account: TripoAccount; compact?: boolean; service?: Service }) {
  const path = usePathname();
  const router = useRouter();
  const [pending, start] = useTransition();
  const label = SERVICE_LABEL[service];
  if (!account.ready) return <p className="text-sm text-muted">{label} isn’t set up on the server yet.</p>;
  if (!isConnected(account, service))
    return (
      <a href={`/api/${service}/connect?next=${encodeURIComponent(path)}`} className={compact ? buttonQuiet : button}>
        Connect {label}
      </a>
    );
  return (
    <span className="inline-flex flex-wrap items-center gap-2 text-sm text-muted">
      <span>{label} connected</span>
      <button type="button" disabled={pending} aria-label={`Disconnect ${label}`} className="text-accent hover:underline" onClick={() => start(async () => (await (service === "rapid" ? disconnectRapid() : disconnectTripo()), router.refresh()))}>
        Disconnect
      </button>
    </span>
  );
}

/** The service's presets with the credits on each (2 or 3 options, so a segmented control). */
export function PresetPicker({ value, onChange, label = "Quality", service = "tripo", disabled = [] }: { value: AnyPreset; onChange: (p: AnyPreset) => void; label?: string; service?: Service; disabled?: AnyPreset[] }) {
  const name = useId();
  const keys = presetKeys(service);
  return (
    <fieldset className="flex flex-col gap-1">
      <legend className="mb-1 text-sm font-medium">{label}</legend>
      <div className={`grid gap-1.5 ${keys.length === 3 ? "grid-cols-3" : "grid-cols-2"}`}>
        {keys.map((k) => {
          const p = presetInfo(k);
          const on = value === k;
          const off = disabled.includes(k);
          return (
            <label key={k} className={`flex min-h-11 flex-col items-center justify-center rounded-md border px-2 py-1.5 text-center text-sm ${off ? "cursor-not-allowed opacity-50" : "cursor-pointer"} ${on ? "border-accent bg-accent-soft text-accent" : "border-border bg-surface hover:bg-surface-2"}`}>
              <input type="radio" name={name} value={k} checked={on} disabled={off} onChange={() => onChange(k)} className="sr-only" />
              <span className="font-semibold">{p.label}</span>
              <span className="text-xs tabular-nums">{service === "rapid" ? "about " : ""}{p.credits} credits</span>
            </label>
          );
        })}
      </div>
      <p className="text-xs text-muted">{presetInfo(value).hint}</p>
    </fieldset>
  );
}

/** The request page's button and its confirm step (pick: three presets, prompt folded). */
export function GenerateButton({ requestId, account, prompt, hasHidden, picture, busy, again, service = "rapid", quiet = false }: { requestId: string; account: TripoAccount; prompt: string; hasHidden: boolean; picture: TripoPicturePreview | null; busy: boolean; again: boolean; service?: Service; quiet?: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [preset, setPreset] = useState<AnyPreset>(defaultPreset(service));
  const [text, setText] = useState(prompt);
  // Unset until the DM picks, so a picture painted after the page loaded becomes the default.
  const [wordsPick, setWords] = useState<boolean | null>(null);
  const words = wordsPick ?? !picture;
  const [hidden, setHidden] = useState(false);
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const promptId = useId();
  if (!account.ready || !isConnected(account, service)) return <TripoConnect account={account} service={service} compact={quiet} />;
  const label = SERVICE_LABEL[service];
  const rapid = service === "rapid";
  // Rapid's High reads a picture; with words only it isn't offered.
  const noHigh: AnyPreset[] = rapid && (words || !picture) ? ["high"] : [];
  const chosen = noHigh.includes(preset) ? "standard" : preset;
  const cost = presetInfo(chosen).credits;
  const go = () =>
    start(async () => {
      setError("");
      const r = await generateWithTripo({ requestId, service, preset: chosen, source: words ? "text" : "image", prompt: text === prompt ? undefined : text, includeHidden: hidden });
      if (!r.ok) return setError(r.error);
      setOpen(false);
      router.refresh();
    });
  return (
    <>
      <button type="button" className={quiet ? buttonQuiet : button} disabled={busy} onClick={() => setOpen(true)}>
        {busy ? "Making the model…" : again ? `Generate again with ${label}` : `Generate with ${label}`}
      </button>
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title={`Generate with ${label}`}
        footer={
          <>
            <button type="button" className={buttonQuiet} onClick={() => setOpen(false)}>
              Cancel
            </button>
            <button type="button" className={button} disabled={pending || !text.trim()} onClick={go}>
              {pending ? "Sending…" : `Generate · ${rapid ? "about " : ""}${cost} credits`}
            </button>
          </>
        }
      >
        <div className="flex w-full flex-col gap-4 sm:w-[30rem]">
          <PresetPicker value={chosen} onChange={setPreset} service={service} disabled={noHigh} />
          <SourcePicker picture={picture} words={words} onWords={setWords} service={service} />
          <details className="rounded-md border border-border">
            <summary className="cursor-pointer px-3 py-2 text-sm font-medium">{words || rapid ? "See or edit the words" : "See the words (not sent with a picture)"}</summary>
            <div className="flex flex-col gap-3 px-3 pb-3">
              <label htmlFor={promptId} className="text-sm font-medium">
                What {label} is told
              </label>
              <textarea id={promptId} rows={7} maxLength={1024} className={textarea} value={text} onChange={(e) => setText(e.target.value)} />
              <span className="text-xs text-muted tabular-nums">{text.length} / 1024</span>
              {hasHidden && (
                <label className="flex min-h-11 items-center gap-2 text-sm">
                  <input type="checkbox" checked={hidden} onChange={(e) => setHidden(e.target.checked)} className="size-4" /> Include hidden details (only {label} sees them)
                </label>
              )}
            </div>
          </details>
          <p className="text-xs text-muted">
            {rapid ? `Rapid Assets this month: ${account.rapid.monthCredits.toLocaleString()} credits. The log keeps what Rapid Assets charges.` : `Tripo this month: ${account.monthCredits.toLocaleString()} credits. Tripo doesn’t charge for failed tries.`}
          </p>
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

/** What Tripo builds from: the picture (shown) or the words. Two options, so a segmented pair. */
function SourcePicker({ picture, words, onWords, service = "tripo" }: { picture: TripoPicturePreview | null; words: boolean; onWords: (w: boolean) => void; service?: Service }) {
  const name = useId();
  const rapid = service === "rapid";
  const who = SERVICE_LABEL[service];
  if (!picture) return <p className="text-sm">{who} builds it from the words below. For a closer match, paint a concept picture first.</p>;
  const opt = (on: boolean, label: string, value: boolean) => (
    <label className={`flex min-h-11 cursor-pointer items-center justify-center rounded-md border px-2 py-1.5 text-center text-sm font-semibold ${on ? "border-accent bg-accent-soft text-accent" : "border-border bg-surface hover:bg-surface-2"}`}>
      <input type="radio" name={name} checked={on} onChange={() => onWords(value)} className="sr-only" />
      {label}
    </label>
  );
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-1 text-sm font-medium">Build from</legend>
      <div className="grid grid-cols-2 gap-1.5">
        {opt(!words, rapid ? "Picture + words" : "The picture", false)}
        {opt(words, rapid ? "Words only" : "Words", true)}
      </div>
      {words ? (
        <p className="text-sm">{who} reads the words below (up to 1,024 characters). No picture is sent.</p>
      ) : (
        <div className="flex items-start gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element -- short-lived signed link */}
          <img src={picture.url} alt={`What ${who} gets: ${picture.label}`} className="h-28 w-auto rounded-md border border-border bg-surface-2 object-contain" />
          <p className="text-sm">
            {rapid
              ? `Rapid Assets gets this picture, ${picture.label}, and the words below together.`
              : `Tripo gets only this picture, ${picture.label}. It reads no words with a picture, so the picture has to show everything.`}
          </p>
        </div>
      )}
    </fieldset>
  );
}

/**
 * The concept picture Tripo builds from (note #474): painted from every answer on the request with
 * the free AI pictures, so the model matches the brief. Shown big enough to judge before any credits.
 */
export function ConceptPicture({ requestId, kind, picture, paint, hasHidden }: { requestId: string; kind: ModelKind; picture: TripoPicturePreview | null; paint: PaintState; hasHidden: boolean }) {
  const router = useRouter();
  const [hidden, setHidden] = useState(false);
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const concept = picture?.kind === "concept" ? picture : null;
  const go = () =>
    start(async () => {
      setError("");
      const r = await paintConcept({ requestId, includeHidden: hidden }).catch(() => ({ ok: false as const, error: "Couldn't paint it. Try again." }));
      if (!r.ok) return setError(r.error);
      router.refresh();
    });
  const figure = kind === "character" || kind === "creature";
  return (
    <div className="flex flex-col gap-3 rounded-md border border-border p-3">
      <div className="flex flex-col gap-1">
        <h3 className="text-sm font-semibold">Concept picture for the 3D model</h3>
        <p className="text-sm text-muted">
          {concept
            ? "The model is built from this picture. If it’s off, paint it again or edit the request first."
            : `Painted from every answer on this request${figure ? ", whole body, front on" : ""}. Free, and you check it before any credits are spent.`}
        </p>
      </div>
      {concept && (
        <a href={concept.url} target="_blank" rel="noreferrer" className="self-start">
          {/* eslint-disable-next-line @next/next/no-img-element -- short-lived signed link */}
          <img src={concept.url} alt="Concept picture painted from the brief" className="max-h-80 w-auto rounded-md border border-border bg-surface-2 object-contain" />
        </a>
      )}
      {picture && !concept && <p className="text-sm">Without one, the model uses {picture.label}.</p>}
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" className={concept ? buttonQuiet : button} disabled={pending || !paint.ready} onClick={go}>
          {pending ? "Painting… (about 10 seconds)" : concept ? "Paint again" : "Paint from the brief"}
        </button>
        <span className="text-xs text-muted">{paint.ready ? `${paint.left} free pictures left today` : paint.why}</span>
      </div>
      {hasHidden && (
        <label className="flex min-h-11 items-center gap-2 text-sm">
          <input type="checkbox" checked={hidden} onChange={(e) => setHidden(e.target.checked)} className="size-4" /> Paint the hidden details too
        </label>
      )}
      {error && (
        <p role="alert" className="text-sm text-bad">
          {error}
        </p>
      )}
    </div>
  );
}

const STATUS: Record<GenerationStatus, { label: string; tone: string }> = {
  sending: { label: "Waiting its turn", tone: "text-muted" },
  queued: { label: "Queued at SERVICE", tone: "text-muted" },
  running: { label: "SERVICE is building", tone: "text-accent" },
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
  const who = SERVICE_LABEL[serviceOf(t.provider)];
  const s = { ...STATUS[t.status], label: STATUS[t.status].label.replace("SERVICE", who) };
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
            <When iso={t.created_at} /> · {who} {presetInfo(t.preset).label}
          </span>
          <span className={`font-semibold ${s.tone}`}>{s.label}</span>
          {t.inUse && <span className="rounded-full bg-good/15 px-2 text-xs font-semibold text-good">In use</span>}
        </div>
        <span className="text-xs text-muted">
          {credits(t)} · {t.source === "import" ? "brought in from Rapid Assets" : t.source === "image" ? "from a picture" : "from words"} · {t.created_by_name}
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

/** The request page's model history, Tripo and Rapid Assets (pick 5 C: here, plus the full log). */
export function TripoHistory({ worldId, tries }: { worldId: string; tries: TripoTry[] }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  const pollError = useTripoPoll(worldId, tries.some((t) => isActive(t.status)));
  if (!tries.length) return null;
  return (
    <section aria-label="Model history" className="flex flex-col gap-2">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-base font-semibold">Model history</h2>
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
  const msg =
    p.get("tripo") === "connected"
      ? { ok: true, text: "Tripo is connected. The Generate button spends your Studio plan credits." }
      : p.get("rapid") === "connected"
        ? { ok: true, text: "Rapid Assets is connected. The Generate button spends your Rapid Assets plan credits." }
        : p.get("tripo_error") || p.get("rapid_error")
          ? { ok: false, text: (p.get("tripo_error") || p.get("rapid_error"))! }
          : null;
  if (!msg) return null;
  return (
    <p role={msg.ok ? "status" : "alert"} className={`rounded-md border px-3 py-2 text-sm ${msg.ok ? "border-good/40 bg-good/10" : "border-bad/40 bg-bad/10 text-bad"}`}>
      {msg.text}
    </p>
  );
}

/**
 * A picture request's button (Carter, Dec 9): Rapid Assets paints it from every answer, condensed to
 * 2,000 characters when longer. The DM sees exactly what is sent before any credits are spent.
 */
export function PictureButton({ requestId, account, prompt, condensed, busy, again }: { requestId: string; account: TripoAccount; prompt: string; condensed: { how: "ai" | "cut"; from: number } | null; busy: boolean; again: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState(prompt);
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const promptId = useId();
  if (!account.ready || !account.rapid.connected) return <TripoConnect account={account} service="rapid" />;
  const cost = presetInfo("picture").credits;
  const go = () =>
    start(async () => {
      setError("");
      const r = await generateWithTripo({ requestId, service: "rapid", preset: "picture", source: "text", prompt: text === prompt ? undefined : text });
      if (!r.ok) return setError(r.error);
      setOpen(false);
      router.refresh();
    });
  return (
    <>
      <button type="button" className={button} disabled={busy} onClick={() => setOpen(true)}>
        {busy ? "Making the picture…" : again ? "Make another picture" : "Make the picture"}
      </button>
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title="Make the picture with Rapid Assets"
        footer={
          <>
            <button type="button" className={buttonQuiet} onClick={() => setOpen(false)}>
              Cancel
            </button>
            <button type="button" className={button} disabled={pending || !text.trim()} onClick={go}>
              {pending ? "Sending…" : `Make it · about ${cost} credits`}
            </button>
          </>
        }
      >
        <div className="flex w-full flex-col gap-3 sm:w-[32rem]">
          <label htmlFor={promptId} className="text-sm font-medium">
            What Rapid Assets is told
          </label>
          <textarea id={promptId} rows={10} maxLength={2000} className={textarea} value={text} onChange={(e) => setText(e.target.value)} />
          <span className="text-xs text-muted tabular-nums">
            {text.length.toLocaleString()} / 2,000
            {condensed && (condensed.how === "ai" ? ` · shortened by AI from ${condensed.from.toLocaleString()} characters, keeping every detail` : ` · cut from ${condensed.from.toLocaleString()} characters (AI wasn't available): check the end`)}
          </span>
          <p className="text-xs text-muted">The picture saves to Assets. If the entry has no picture yet (or only sample art), it becomes the entry’s picture. Otherwise it waits on the entry as another option. Rapid Assets this month: {account.rapid.monthCredits.toLocaleString()} credits.</p>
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
