"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState, useTransition } from "react";
import { button, buttonQuiet, select } from "@/components/ui/styles";
import { saveModelRequest } from "./actions";
import { cardFill, DETAIL_CARDS, fieldShown, HIDDEN_CARD, KIND_CARDS, KINDS, missingToSend, QUICK_CARDS, readiness, type Answers, type Card, type ModelKind } from "./catalog";
import { FieldInput } from "./field-input";
import { wikiFill } from "./wiki-fill";
import { mergeWikiFill } from "./wiki-fill-fields";
import { editHref } from "@/lib/back-path";
import { coveredTopics, knownLooks } from "./known-looks";

export type FlowEntry = { id: string; name: string; typeLabel: string; pictureUrl: string | null; context: { label: string; text: string }[] };

/**
 * The request flow (pick 2 B): a quick pass that's enough to send, then detail cards to open
 * in any order, with a meter for how ready the request is. A new DM request fills the detail
 * cards from the wiki first (note #516). The brief text is no longer shown: nobody needed it.
 */
export function RequestFlow({
  mode,
  entry,
  worldId,
  campaignId,
  initial,
  doneHref,
  medium = "model",
}: {
  /** picture: a Rapid Assets picture. The 3D-only cards (what it's for, detail level) are left out. */
  medium?: "model" | "picture";
  mode: "dm" | "player";
  entry: FlowEntry;
  worldId: string;
  campaignId?: string;
  /** Not shown any more (the brief panel is gone); kept so callers needn't change. */
  worldName?: string;
  initial: { id?: string; kind: ModelKind; answers: Answers; hidden?: string; approved?: boolean };
  /** "{id}" is replaced with the request id. */
  doneHref: string;
}) {
  const router = useRouter();
  const kindId = useId();
  const [kind, setKind] = useState<ModelKind>(initial.kind);
  const [a, setA] = useState<Answers>(() => ({ oneline: entry.context.find((c) => c.label === "Summary")?.text ?? "", ...(medium === "picture" ? { use: "screen" } : {}), ...initial.answers }));
  const quick = medium === "picture" ? QUICK_CARDS.filter((c) => c.key !== "use") : QUICK_CARDS;
  const [hidden, setHidden] = useState(initial.hidden ?? "");
  const [open, setOpen] = useState<string | null>(null);
  // Note #516: reading the wiki, and what it filled (a field counts while it still holds the wiki's text).
  const [reading, setReading] = useState(false);
  // Review #552: say so when the wiki had nothing to give, instead of a silent empty page.
  const [readNone, setReadNone] = useState(false);
  const here = usePathname();
  const [fromWiki, setFromWiki] = useState<Answers>({});
  const wikiCount = Object.keys(fromWiki).filter((k) => a[k] === fromWiki[k]).length;
  const asked = useRef(new Set<ModelKind>());
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const set = (k: string, v: string) => setA((x) => ({ ...x, [k]: v }));
  const meter = readiness(kind, a);
  const detail: Card[] = [KIND_CARDS[kind], ...DETAIL_CARDS.filter((c) => medium !== "picture" || c.key !== "level"), ...(mode === "dm" ? [HIDDEN_CARD] : [])];
  // A new DM request: fill empty fields from what the wiki already says, once per kind.
  useEffect(() => {
    const kinds = asked.current;
    if (mode !== "dm" || initial.id || kinds.has(kind)) return;
    kinds.add(kind);
    let live = true;
    let done = false;
    setReading(true);
    wikiFill({ worldId, entityId: entry.id, kind })
      .then((res) => {
        done = true;
        if (!live) return;
        setReading(false);
        if (!res.ok) return;
        setReadNone(!Object.keys(res.answers).length);
        setA((x) => mergeWikiFill(x, res.answers).answers);
        // Only fields that were empty take the wiki's text, so only those can match and count.
        setFromWiki((x) => ({ ...x, ...res.answers }));
      })
      .catch(() => {
        done = true;
        if (live) setReading(false);
      });
    return () => {
      live = false;
      // Unmounted before it answered (or React's dev double run): let the next mount ask again.
      if (!done) kinds.delete(kind);
    };
  }, [mode, initial.id, kind, worldId, entry.id]);
  const missing = missingToSend(a);
  // Review #553: the usual look of the species or creature named, sent to the generator for the DM.
  const looks = kind === "character" || kind === "creature" ? knownLooks([a.oneline, a.ancestry, a.face, a.like, a.shape, a.skin, a.head].filter(Boolean).join("\n"), Object.values(a).join("\n"), coveredTopics(a)) : [];
  const send = () => {
    if (missing) return setError(missing);
    setError("");
    start(async () => {
      try {
        const { id } = await saveModelRequest({
          id: initial.id,
          worldId,
          campaignId,
          entityId: entry.id,
          kind,
          medium,
          answers: a,
          ...(mode === "dm" ? { hidden, approve: !initial.id } : {}),
        });
        router.push(doneHref.replace("{id}", id));
      } catch (e) {
        setError(e instanceof Error ? e.message : "Couldn't save. Try again.");
      }
    });
  };
  const sendLabel = mode === "player" ? (initial.id ? "Send changes to the DM" : "Send to the DM") : initial.id ? "Save changes" : "Add to the build list";

  return (
    <div className="max-w-3xl">
      <div className="flex min-w-0 flex-col gap-5">
        <section aria-label="What it is" className="flex items-center gap-3 rounded-lg border border-border bg-surface p-3">
          {entry.pictureUrl ? (
            // eslint-disable-next-line @next/next/no-img-element -- signed URL
            <img src={entry.pictureUrl} alt="" className="size-16 shrink-0 rounded-md object-cover" />
          ) : (
            <div aria-hidden="true" className="flex size-16 shrink-0 items-center justify-center rounded-md bg-surface-2 text-2xl text-muted">
              ◇
            </div>
          )}
          <div className="flex min-w-0 flex-1 flex-col gap-1.5">
            <div className="text-xs text-muted">{entry.typeLabel}</div>
            <div className="text-lg leading-tight font-semibold">{entry.name}</div>
            <div className="flex flex-wrap items-center gap-2">
              <label htmlFor={kindId} className="text-sm text-muted">
                Model it as
              </label>
              <select id={kindId} value={kind} onChange={(e) => setKind(e.target.value as ModelKind)} className={`${select} w-auto`}>
                {KINDS.map((k) => (
                  <option key={k.value} value={k.value}>
                    {k.label}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </section>

        <section aria-labelledby="quick-pass" className="flex flex-col gap-4 rounded-lg border border-border bg-surface p-4">
          <div className="flex flex-col gap-0.5">
            <h2 id="quick-pass" className="text-base font-semibold">
              Quick pass
            </h2>
            <p className="text-sm text-muted">Enough to send. About a minute.</p>
          </div>
          {quick.map((c) => (
            <div key={c.key} className="flex flex-col gap-2">
              {c.fields.filter((f) => fieldShown(f, a)).map((f) => (
                <FieldInput key={f.key} field={f} value={a[f.key] ?? ""} onChange={(v) => set(f.key, v)} worldId={worldId} />
              ))}
            </div>
          ))}
        </section>

        <section aria-labelledby="add-detail" className="flex flex-col gap-2">
          <div className="flex flex-wrap items-end justify-between gap-2">
            <div className="flex flex-col gap-0.5">
              <h2 id="add-detail" className="text-base font-semibold">
                Add detail <span className="font-normal text-muted">(optional)</span>
              </h2>
              <p className="text-sm text-muted">Open any card, in any order. More detail, more realistic.</p>
              {(reading || wikiCount > 0) && (
                <p role="status" data-testid="wiki-fill" className="text-sm text-accent">
                  {reading ? "Reading the wiki for details…" : `Filled ${wikiCount} ${wikiCount === 1 ? "detail" : "details"} from the wiki. Check them and change anything.`}
                </p>
              )}
              {!reading && readNone && wikiCount === 0 && mode === "dm" && (
                <p role="status" data-testid="wiki-none" className="text-sm text-muted">
                  The wiki doesn&apos;t describe how {entry.name} looks yet.{" "}
                  <a href={editHref(worldId, entry.id, here)} className="text-accent underline">
                    Add a look to their page
                  </a>{" "}
                  or fill the cards below.
                </p>
              )}
              {looks.length > 0 && (
                <p data-testid="known-looks" className="text-sm text-muted">
                  Added for you:{" "}
                  {looks.map((l, i) => (
                    <span key={l.name}>
                      {i > 0 && "; "}
                      <span className="font-medium text-text">{l.name}</span> ({l.traits.join(", ")})
                    </span>
                  ))}
                  . Write your own in a card to change one.
                </p>
              )}
            </div>
            <Meter score={meter.score} label={meter.label} />
          </div>
          <ul className="flex flex-col overflow-hidden rounded-lg border border-border bg-surface">
            {detail.map((c) => {
              const fill = c.dmOnly ? (hidden.trim() ? 2 : 0) : cardFill(c, a);
              const isOpen = open === c.key;
              return (
                <li key={c.key} className={`border-t border-border first:border-t-0 ${c.dmOnly ? "bg-dm-only-soft" : ""}`}>
                  <button type="button" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : c.key)} className="flex min-h-12 w-full items-center gap-3 px-3.5 py-2 text-left hover:bg-surface-2">
                    <span aria-hidden="true" className={`flex size-5 shrink-0 items-center justify-center rounded-full border text-xs ${fill === 2 ? "border-accent bg-accent text-accent-text" : fill === 1 ? "border-accent text-accent" : "border-border text-muted"}`}>
                      {fill === 2 ? "✓" : fill === 1 ? "•" : ""}
                    </span>
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="font-medium">{c.title}</span>
                      {!isOpen && <span className="truncate text-xs text-muted">{c.why}</span>}
                    </span>
                    <span className="shrink-0 text-sm text-muted">{fill === 2 ? "Done" : fill === 1 ? "Started" : "+ Add"}</span>
                  </button>
                  {isOpen && (
                    <div className="flex flex-col gap-3 px-3.5 pt-1 pb-4">
                      <p className="text-sm text-muted">{c.why}</p>
                      {c.dmOnly ? (
                        <FieldInput field={c.fields[0]} value={hidden} onChange={setHidden} />
                      ) : (
                        c.fields.filter((f) => fieldShown(f, a)).map((f) => <FieldInput key={f.key} field={f} value={a[f.key] ?? ""} onChange={(v) => set(f.key, v)} worldId={worldId} />)
                      )}
                      <div className="flex gap-2">
                        <button type="button" className={buttonQuiet} onClick={() => setOpen(detail[detail.indexOf(c) + 1]?.key ?? null)}>
                          {fill ? "Next card" : "Skip"}
                        </button>
                        <button type="button" className="text-sm text-muted hover:underline" onClick={() => setOpen(null)}>
                          Close
                        </button>
                      </div>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </section>

        <div className={`sticky ${mode === "player" ? "bottom-[calc(3.5rem+env(safe-area-inset-bottom))] sm:bottom-0" : "bottom-0"} z-10 -mx-4 flex flex-wrap items-center gap-3 border-t border-border bg-bg/95 px-4 py-3 backdrop-blur lg:static lg:mx-0 lg:border-0 lg:bg-transparent lg:p-0`}>
          <button type="button" className={button} disabled={pending} onClick={send}>
            {pending ? "Saving…" : sendLabel}
          </button>
          {error && (
            <p role="alert" className="text-sm text-bad">
              {error}
            </p>
          )}
        </div>
      </div>

    </div>
  );
}

export function Meter({ score, label }: { score: number; label: string }) {
  return (
    <div className="flex min-w-44 flex-col gap-1" role="meter" aria-label="Ready to build" aria-valuemin={0} aria-valuemax={100} aria-valuenow={score} aria-valuetext={`${score}%, ${label}`}>
      <div className="flex justify-between gap-2 text-xs">
        <span className="text-muted">Ready to build</span>
        <span className="font-semibold">{label}</span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-surface-2">
        <div className="h-full rounded-full bg-accent transition-[width]" style={{ width: `${score}%` }} />
      </div>
    </div>
  );
}
