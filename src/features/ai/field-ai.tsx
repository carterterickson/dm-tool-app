"use client";

import { useState, useTransition } from "react";
import { QuillIcon } from "@/features/create/rollers";
import { suggestFields, type FieldSuggestInput } from "./field-suggest";
import { gist, hasMore } from "./gist";

type FieldAiProps = {
  /** Read when pressed, so it sees what the DM typed so far. One field in `ask`. */
  input: () => Omit<FieldSuggestInput, "count" | "previous">;
  onPick: (text: string) => void;
  /** The field's name, for the button's label and the list. */
  label: string;
  /** The wide button's words before the first ask; default "Suggest with AI". */
  cta?: string;
  /** Screen-reader name for the wide button when several sit on one page. */
  ctaLabel?: string;
  /** Keep the list open after a pick (taking the picked one off), for adding several. */
  keepOpen?: boolean;
  /** Keep every option after a pick, marking the one in use, so the DM can switch (note #401). */
  keepAll?: boolean;
  /** "Save for later" on each option (e.g. to the Inbox). Resolves when saved. */
  onSave?: (text: string) => Promise<void>;
  /** Stand-in for the server call (dev previews). */
  call?: typeof suggestFields;
};

/**
 * AI help for a field the DM has to invent: three options grounded in the campaign. Picking one
 * fills the field; nothing is saved until the form is. Returns the quill button and the options
 * list separately, so a form can put the button in the label row and the list under the field.
 */
export function useFieldAi({ input, onPick, label, cta = "Suggest with AI", ctaLabel, keepOpen = false, keepAll = false, onSave, call = suggestFields }: FieldAiProps) {
  const [options, setOptions] = useState<string[]>([]);
  const [picked, setPicked] = useState("");
  const [error, setError] = useState("");
  const [busy, start] = useTransition();
  const [open, setOpen] = useState(false);
  const name = label.toLowerCase();

  const ask = () => {
    setError("");
    setOpen(true);
    const base = input();
    const key = base.ask[0]?.key;
    start(async () => {
      const r = await call({
        ...base,
        count: 3,
        previous: options,
      }).catch(() => ({
        ok: false as const,
        error: "Couldn't reach the AI. Try again.",
      }));
      if (r.ok) setOptions((key && r.options[key]) || Object.values(r.options)[0] || []);
      else setError(r.error);
    });
  };

  const icon = (
    <button
      type="button"
      onClick={ask}
      disabled={busy}
      aria-busy={busy}
      aria-label="Suggest with AI"
      title={`Suggest ${name} with AI`}
      className="grid size-7 place-items-center rounded-md text-muted hover:bg-surface-2 hover:text-accent disabled:opacity-60"
    >
      <QuillIcon size={14} className={busy ? "animate-pulse" : ""} />
    </button>
  );

  const wide = (
    <button
      type="button"
      onClick={ask}
      disabled={busy}
      aria-busy={busy}
      aria-label={!busy && !options.length ? ctaLabel : undefined}
      className="inline-flex min-h-9 items-center gap-1.5 self-start rounded-md px-2 text-sm font-medium text-accent hover:bg-surface-2 disabled:opacity-60"
    >
      <QuillIcon size={14} className={busy ? "animate-pulse" : ""} />
      {busy ? "Thinking…" : options.length ? "Three more" : cta}
    </button>
  );

  const list =
    open && (error || options.length > 0 || busy) ? (
      <div className="flex flex-col gap-1 font-normal" role="group" aria-label="AI suggestions">
        {busy && <span className="text-xs text-muted">Thinking… (about 10 seconds)</span>}
        {error && (
          <span role="alert" className="text-sm text-bad">
            {error}
          </span>
        )}
        {!busy &&
          options.map((o) => (
            <AiOption
              key={o}
              text={o}
              picked={keepAll && picked === o}
              onSave={onSave && (() => onSave(o))}
              onPick={() => {
                onPick(o);
                if (keepAll) setPicked(o);
                else if (keepOpen) setOptions((list) => list.filter((x) => x !== o));
                else setOpen(false);
              }}
            />
          ))}
        {!busy && options.length > 0 && (
          <span className="flex gap-3 text-xs">
            <button type="button" onClick={ask} className="min-h-9 font-medium text-accent hover:underline">
              Three more
            </button>
            <button type="button" onClick={() => setOpen(false)} className="min-h-9 text-muted hover:underline">
              Close
            </button>
          </span>
        )}
      </div>
    ) : null;

  const pick = (o: string) => {
    onPick(o);
    if (keepAll) setPicked(o);
    else if (keepOpen) setOptions((list) => list.filter((x) => x !== o));
    else setOpen(false);
  };
  return { icon, wide, list, state: { options, busy, error, open, picked, ask, pick, close: () => setOpen(false) } };
}

/** The labelled button with its options underneath, for places with room. */
export function FieldAi(props: FieldAiProps) {
  const { wide, list } = useFieldAi(props);
  return (
    <div className="flex flex-col gap-2">
      {wide}
      {list}
    </div>
  );
}

/**
 * One AI option as a one-line summary (note on #344). Pressing it picks the whole text;
 * "Read all" opens the rest first. The full text is what gets saved.
 */
export function AiOption({ text, onPick, picked = false, onSave }: { text: string; onPick: () => void; picked?: boolean; onSave?: () => Promise<void> }) {
  const [all, setAll] = useState(false);
  const [saved, setSaved] = useState<"" | "saving" | "saved" | "error">("");
  const more = hasMore(text);
  const save = async () => {
    if (!onSave || saved === "saving" || saved === "saved") return;
    setSaved("saving");
    try {
      await onSave();
      setSaved("saved");
    } catch {
      setSaved("error");
    }
  };
  const chip = "min-h-9 shrink-0 rounded-md px-2 text-xs font-medium whitespace-nowrap hover:bg-surface-2";
  return (
    <div className={`flex flex-wrap items-start gap-1 rounded-md border bg-surface ${picked ? "border-accent bg-accent/5" : "border-border hover:border-accent"}`}>
      <button type="button" onClick={onPick} aria-pressed={picked} className="min-h-9 min-w-0 flex-1 basis-60 rounded-md px-3 py-2 text-left text-sm text-text hover:bg-surface-2">
        {picked && <span className="mr-1.5 text-xs font-semibold text-accent">✓ In use</span>}
        <span className={all ? "whitespace-pre-line" : ""}>{more && !all ? gist(text) : text}</span>
      </button>
      {more && (
        <button type="button" aria-expanded={all} onClick={() => setAll((v) => !v)} className={`${chip} text-accent`}>
          {all ? "Less" : "Read all"}
        </button>
      )}
      {onSave && (
        <button type="button" onClick={save} disabled={saved === "saving" || saved === "saved"} className={`${chip} ${saved === "error" ? "text-bad" : saved === "saved" ? "text-good" : "text-muted"}`}>
          {saved === "saving" ? "Saving…" : saved === "saved" ? "✓ In your Inbox" : saved === "error" ? "Didn't save. Retry" : "Save for later"}
        </button>
      )}
    </div>
  );
}
