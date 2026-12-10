"use client";

import { useId, useEffect, useLayoutEffect, useRef, useState, useTransition, type ReactNode } from "react";
import { QuillIcon } from "@/features/create/rollers";
import { suggestFields, type FieldSuggestInput } from "./field-suggest";
import { gist, hasMore } from "./gist";
import { markOptionUsed, savedOptions, type SavedOption } from "./option-bank";
import { sameOption } from "./option-bank-key";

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
  /** The confirm button's words after editing an option, e.g. "Add clue". Default "Use this". */
  useLabel?: string;
  /** "Save for later" on each option (e.g. to the Inbox). Resolves when saved. */
  onSave?: (text: string) => Promise<void>;
  /** How an option shows in the list: a tag before it and/or its own one-line summary (notes #428, #430). */
  view?: OptionView;
  /** Stand-in for the server call (dev previews). */
  call?: typeof suggestFields;
  /** Options saved from earlier asks (review #500). Default: the saved-options store; none in dev previews. */
  saved?: (input: Omit<FieldSuggestInput, "count" | "previous">) => Promise<SavedOption[]>;
  /** The field's current value: the option matching it shows as in use. */
  current?: string;
};

/** How many saved options show before "Show all". */
const SAVED_SHOWN = 6;

/**
 * How one option shows: a tag before it (e.g. "True"), the text to show (default: all of it) and the
 * one line shown until "Read all" (default: its first sentence). Picking still uses the whole text.
 */
export type OptionView = (text: string) => { tag?: ReactNode; text?: string; gist?: string };

/**
 * AI help for a field the DM has to invent: three options grounded in the campaign. Picking one
 * fills the field; nothing is saved until the form is. Returns the quill button and the options
 * list separately, so a form can put the button in the label row and the list under the field.
 */
export function useFieldAi({ input, onPick, label, cta = "Suggest with AI", ctaLabel, keepOpen = false, keepAll = false, useLabel = "Use this", onSave, view, call, saved, current }: FieldAiProps) {
  const [options, setOptions] = useState<string[]>([]);
  // Options that came from earlier asks rather than this one (review #500).
  const [old, setOld] = useState<string[]>([]);
  const [allOld, setAllOld] = useState(false);
  const [picked, setPicked] = useState("");
  const [error, setError] = useState("");
  const [busy, start] = useTransition();
  const [open, setOpen] = useState(false);
  const name = label.toLowerCase();
  const live = !call || call === suggestFields;
  const load = saved ?? (live ? savedOptions : undefined);
  const askAi = call ?? suggestFields;

  const remember = (t: string) => {
    if (!live) return;
    try {
      void markOptionUsed(input(), t).catch(() => {});
    } catch {
      /* saving the choice is a convenience */
    }
  };
  const choose = (o: string, t: string) => {
    onPick(t);
    remember(t);
    if (keepAll) {
      setPicked(t);
      // An edited version joins the list as its own option, so it shows as the one in use.
      if (!sameOption(o, t)) setOptions((list) => (list.some((x) => sameOption(x, t)) ? list : [t, ...list]));
    } else if (keepOpen) setOptions((list) => list.filter((x) => x !== o));
    else setOpen(false);
  };

  /** Opens the list. The first time, saved options show if there are any; otherwise (and on "Three more") the AI is asked. */
  const ask = (skipSaved = options.length > 0 || old.length > 0) => {
    setError("");
    setOpen(true);
    const base = input();
    const key = base.ask[0]?.key;
    start(async () => {
      if (!skipSaved && load) {
        const prior = await load(base).catch(() => [] as SavedOption[]);
        // The one in use first, then ones used before, then the rest, newest first.
        const rank = (p: SavedOption) => (current && sameOption(current, p.text) ? 0 : p.used ? 1 : 2);
        const texts = [...prior]
          .sort((a, b) => rank(a) - rank(b))
          .map((p) => p.text)
          .filter((t, i, all) => all.findIndex((x) => sameOption(x, t)) === i);
        if (texts.length) {
          setOld(texts);
          setOptions(texts);
          return;
        }
      }
      const r = await askAi({
        ...base,
        count: 3,
        previous: options.slice(0, 9),
      }).catch(() => ({
        ok: false as const,
        error: "Couldn't reach the AI. Try again.",
      }));
      if (r.ok) {
        const fresh = ((key && r.options[key]) || Object.values(r.options)[0] || []).filter((t) => !options.some((x) => sameOption(x, t)));
        // New ones on top; earlier ones stay so the DM can still switch to them (review #500).
        setOptions((list) => (keepAll || old.length ? [...fresh, ...list] : fresh));
      } else setError(r.error);
    });
  };
  const askMore = () => ask(true);
  // Reopening shows the options already here; only "Three more" asks the AI again (Codex on #537).
  const openOrAsk = () => {
    if (options.length && !open) return setOpen(true);
    ask();
  };
  const isPicked = (o: string) => (picked ? sameOption(picked, o) : !!current && sameOption(current, o));

  const icon = (
    <button
      type="button"
      onClick={openOrAsk}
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
      onClick={openOrAsk}
      disabled={busy}
      aria-busy={busy}
      aria-label={!busy && !options.length ? ctaLabel : undefined}
      className="inline-flex min-h-9 items-center gap-1.5 self-start rounded-md px-2 text-sm font-medium text-accent hover:bg-surface-2 disabled:opacity-60"
    >
      <QuillIcon size={14} className={busy ? "animate-pulse" : ""} />
      {busy ? "Thinking…" : options.length ? (open ? "Three more" : "Show options") : cta}
    </button>
  );

  const isOld = (o: string) => old.includes(o);
  const fresh = options.filter((o) => !isOld(o));
  const before = options.filter(isOld);
  const beforeShown = allOld ? before : before.slice(0, SAVED_SHOWN);
  const row = (o: string) => (
    <AiOption key={o} text={o} view={view} useLabel={useLabel} picked={keepAll && isPicked(o)} onSave={onSave} onPick={(t) => choose(o, t)} />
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
        {fresh.map(row)}
        {before.length > 0 && <span className="mt-1 text-xs font-semibold text-muted">Saved from before ({before.length})</span>}
        {beforeShown.map(row)}
        {before.length > beforeShown.length && (
          <button type="button" onClick={() => setAllOld(true)} className="min-h-9 self-start text-xs font-medium text-accent hover:underline">
            Show all {before.length}
          </button>
        )}
        {!busy && options.length > 0 && (
          <span className="flex gap-3 text-xs">
            <button type="button" onClick={askMore} className="min-h-9 font-medium text-accent hover:underline">
              {before.length && !fresh.length ? "Three new ones" : "Three more"}
            </button>
            <button type="button" onClick={() => setOpen(false)} className="min-h-9 text-muted hover:underline">
              Close
            </button>
          </span>
        )}
      </div>
    ) : null;

  const pick = (o: string, t: string = o) => choose(o, t);
  return {
    icon,
    wide,
    list,
    state: { options, fresh, before, busy, error, open, picked, isPicked, ask: openOrAsk, askMore, pick, close: () => setOpen(false) },
  };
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
 * "Read all" opens the rest first. "Edit" (card #426) opens the text in a box so the DM can change
 * it before it's used; whatever is in the box is what gets picked and saved.
 */
export function AiOption({
  text,
  onPick,
  picked = false,
  onSave,
  editable = true,
  useLabel = "Use this",
  view,
}: {
  text: string;
  onPick: (text: string) => void;
  picked?: boolean;
  onSave?: (text: string) => Promise<void>;
  /** Show Edit (default). Off only where the option isn't text the DM keeps. */
  editable?: boolean;
  /** The confirm button's words while editing, e.g. "Add clue". */
  useLabel?: string;
  /** How the option shows in the list (a tag, a shorter line). */
  view?: OptionView;
}) {
  const textId = useId();
  const [all, setAll] = useState(false);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(text);
  const [saved, setSaved] = useState<"" | "saving" | "saved" | "error">("");
  // The edited text when there is one, so a tag or gist follows the DM's edit.
  const shown = view?.(draft || text) ?? {};
  const full = shown.text ?? (draft || text);
  const short = shown.gist ?? gist(full);
  const more = shown.gist !== undefined ? shown.gist.trim() !== full.trim() : hasMore(full);
  const save = async () => {
    if (!onSave || saved === "saving" || saved === "saved") return;
    setSaved("saving");
    try {
      await onSave(draft.trim() || text);
      setSaved("saved");
    } catch {
      setSaved("error");
    }
  };
  const chip = "min-h-9 shrink-0 rounded-md px-2 text-xs font-medium whitespace-nowrap hover:bg-surface-2";
  const saveChip = onSave && (
    <button type="button" onClick={save} disabled={saved === "saving" || saved === "saved"} className={`${chip} ${saved === "error" ? "text-bad" : saved === "saved" ? "text-good" : "text-muted"}`}>
      {saved === "saving" ? "Saving…" : saved === "saved" ? "✓ In your Inbox" : saved === "error" ? "Didn't save. Retry" : "Save for later"}
    </button>
  );
  const use = () => {
    const t = draft.trim();
    if (!t) return;
    onPick(t);
    setEditing(false);
  };

  if (editing)
    return (
      <div className="flex flex-col gap-1.5 rounded-md border border-accent bg-surface p-2" role="group" aria-label="Edit suggestion">
        <AutoBox value={draft} onChange={setDraft} label="Edit the suggestion" autoFocus onEnter={use} onEscape={() => setEditing(false)} />
        <span className="flex flex-wrap items-center gap-1">
          <button type="button" onClick={use} disabled={!draft.trim()} className="inline-flex min-h-9 items-center rounded-md bg-accent px-3 text-xs font-semibold text-accent-text hover:opacity-90 disabled:opacity-50">
            {useLabel}
          </button>
          <button type="button" onClick={() => (setEditing(false), setDraft(text))} className={`${chip} text-muted`}>
            Cancel
          </button>
          {saveChip}
        </span>
      </div>
    );

  return (
    <div className={`flex flex-wrap items-start gap-1 rounded-md border bg-surface ${picked ? "border-accent bg-accent/5" : "border-border hover:border-accent"}`}>
      <button type="button" onClick={() => onPick(draft.trim() || text)} aria-pressed={picked} className="min-h-9 min-w-0 flex-1 basis-60 rounded-md px-3 py-2 text-left text-sm text-text hover:bg-surface-2">
        {picked && <span className="mr-1.5 text-xs font-semibold text-accent">✓ In use</span>}
        {shown.tag}
        <span id={textId} className={all ? "whitespace-pre-line" : ""}>{more && !all ? short : full}</span>
      </button>
      {more && (
        <button type="button" aria-expanded={all} onClick={() => setAll((v) => !v)} className={`${chip} text-accent`}>
          {all ? "Less" : "Read all"}
        </button>
      )}
      {editable && (
        <button type="button" onClick={() => setEditing(true)} aria-describedby={textId} title="Change it before you use it" className={`${chip} inline-flex items-center gap-1 text-muted hover:text-accent`}>
          <PencilIcon /> Edit
        </button>
      )}
      {saveChip}
    </div>
  );
}

/** A text box that grows with its text. Enter (without Shift) confirms when `onEnter` is given. */
export function AutoBox({ value, onChange, label, autoFocus, onEnter, onEscape, rows = 1 }: { value: string; onChange: (v: string) => void; label: string; autoFocus?: boolean; onEnter?: () => void; onEscape?: () => void; rows?: number }) {
  const ref = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight + 2}px`;
  }, [value]);
  useEffect(() => {
    if (autoFocus && ref.current) {
      ref.current.focus();
      ref.current.setSelectionRange(ref.current.value.length, ref.current.value.length);
    }
  }, [autoFocus]);
  return (
    <textarea
      ref={ref}
      rows={rows}
      value={value}
      aria-label={label}
      maxLength={4000}
      onChange={(e) => onChange(e.target.value)}
      onKeyDown={(e) => {
        if (e.key === "Enter" && !e.shiftKey && onEnter) {
          e.preventDefault();
          onEnter();
        }
        if (e.key === "Escape" && onEscape) onEscape();
      }}
      className={`w-full resize-none rounded-md px-2.5 py-1.5 text-sm leading-relaxed text-text border border-border bg-surface focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-accent`}
    />
  );
}

export function PencilIcon({ size = 12 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M11.5 2.5l2 2L6 12l-3 1 1-3z" />
    </svg>
  );
}
