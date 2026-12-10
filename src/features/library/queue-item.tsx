"use client";

import { useMemo, useState } from "react";
import { button, buttonQuiet, card, input } from "@/components/ui/styles";
import { resolveQueued } from "./actions";
import { applyConfirmed, checkStatBlock } from "./check-statblock";
import type { Monster } from "./parse-statblock";
import { checkItem, type MagicItem } from "./parse-item";
import { checkSpell, type Spell } from "./parse-spell";
import { toReference } from "./reference";
import { review } from "./review";
import { reviewItem, toItemReference } from "./review-item";
import { reviewSpell, toSpellReference } from "./review-spell";

export type QueuedEntry = {
  id: string;
  kind: "creature" | "spell" | "magic_item";
  name: string;
  pdfPage: number | null;
  bookPage: number | null;
  book: string;
  image: string | null;
  reads: {
    text?: string;
    layerText?: string;
    sharpText?: string;
    reference?: { data: Record<string, unknown>; sameText?: boolean } | null;
    /** Art found beside it on the page; it goes onto the entry when saved. */
    picture?: string;
  };
};

type Question = {
  field: string;
  message: string;
  fixOnly?: boolean;
  choices?: { label: string }[];
};

const SRD = "the SRD 5.2.1";

/** A field's value as one line the DM can correct, or null when it isn't one value. */
function valueOf(obj: Record<string, unknown>, field: string): string | null {
  if (field === "armor_class") {
    const ac = (obj.armor_class as { value: number }[] | undefined)?.[0]?.value;
    return ac === undefined ? "" : String(ac);
  }
  if (!(field in obj)) return null;
  const v = obj[field];
  // Running text is fixed in the read text, not in a one-line box.
  if (
    ["description", "higher_level"].includes(field) ||
    (typeof v === "string" && v.length > 80)
  )
    return null;
  if (v === null || typeof v === "number" || typeof v === "string")
    return v === null ? "" : String(v);
  if (Array.isArray(v) && v.every((x) => typeof x === "string"))
    return v.join(", ");
  return null;
}

function setValue(obj: Record<string, unknown>, field: string, raw: string) {
  const v = raw.trim();
  if (field === "armor_class") {
    const ac = obj.armor_class as { value: number }[];
    obj.armor_class = [{ ...(ac[0] ?? {}), value: Number(v) }];
  } else if (Array.isArray(obj[field]))
    obj[field] = v ? v.split(/\s*,\s*/) : [];
  else if (typeof obj[field] === "number" || obj[field] === null)
    obj[field] = v === "" ? null : Number(v);
  else obj[field] = v;
}

/**
 * One entry the importer couldn't prove, with the page beside its questions: tap the
 * value the page shows, correct a value nobody could read, or confirm one that looks
 * odd but is printed that way. It saves once every question is answered.
 */
export function QueueItem({
  entry,
  knownNames,
}: {
  entry: QueuedEntry;
  knownNames: string[];
}) {
  const [text, setText] = useState(entry.reads.text ?? "");
  const [chosen, setChosen] = useState<Record<string, number>>({});
  const [confirmed, setConfirmed] = useState<Set<string>>(new Set());
  const [overrides, setOverrides] = useState<Record<string, string>>({});
  const [editText, setEditText] = useState(false);
  const [state, setState] = useState<"open" | "busy" | "saved" | "dismissed">(
    "open",
  );
  const [error, setError] = useState("");

  const result = useMemo(() => {
    const opts = {
      layerText: entry.reads.layerText ?? "",
      sharpText: entry.reads.sharpText ?? "",
      knownNames,
      chosen,
    };
    const ref = entry.reads.reference;
    if (entry.kind === "magic_item") {
      const r = reviewItem(text, {
        ...opts,
        reference: ref
          ? { ...toItemReference(ref.data, SRD), sameText: ref.sameText }
          : undefined,
      });
      const obj = structuredClone(r.item) as unknown as Record<string, unknown>;
      for (const [f, v] of Object.entries(overrides)) setValue(obj, f, v);
      const changed = new Set(Object.keys(overrides));
      const questions: Question[] = [
        ...r.issues.filter((i) => !changed.has(i.field)),
        ...checkItem(obj as unknown as MagicItem, knownNames).filter((i) =>
          changed.has(i.field),
        ),
      ];
      return { obj, questions, issues: questions };
    }
    if (entry.kind === "spell") {
      const r = reviewSpell(text, {
        ...opts,
        reference: ref
          ? { ...toSpellReference(ref.data, SRD), sameText: ref.sameText }
          : undefined,
      });
      const obj = structuredClone(r.spell) as unknown as Record<
        string,
        unknown
      >;
      for (const [f, v] of Object.entries(overrides)) setValue(obj, f, v);
      const changed = new Set(Object.keys(overrides));
      const questions: Question[] = [
        ...r.issues.filter((i) => !changed.has(i.field)),
        ...checkSpell(obj as unknown as Spell, knownNames).filter((i) =>
          changed.has(i.field),
        ),
      ];
      return { obj, questions, issues: questions };
    }
    const r = review(text, {
      ...opts,
      reference: ref ? toReference(ref.data, SRD, "2024") : null,
    });
    const obj = structuredClone(r.monster) as unknown as Record<
      string,
      unknown
    >;
    for (const [f, v] of Object.entries(overrides)) setValue(obj, f, v);
    const changed = new Set(Object.keys(overrides));
    const issues = [
      ...r.issues.filter((i) => !changed.has(i.field)),
      ...checkStatBlock(obj as unknown as Monster, knownNames).filter((i) =>
        changed.has(i.field),
      ),
    ];
    const extra = r.warnings
      .filter((w) => w.startsWith("Text without"))
      .map((w) => ({ field: "text", message: w }));
    return { obj, questions: [...issues, ...extra] as Question[], issues };
  }, [entry, text, chosen, overrides, knownNames]);

  const open = result.questions.filter(
    (q) => q.fixOnly || !confirmed.has(q.message),
  );

  async function act(action: "save" | "dismiss") {
    setState("busy");
    setError("");
    let item: Record<string, unknown> = result.obj;
    if (action === "save" && entry.kind === "creature")
      item = applyConfirmed(
        result.obj as unknown as Monster,
        result.issues,
        confirmed,
      ) as unknown as Record<string, unknown>;
    if (action === "save")
      item = {
        ...item,
        ...(entry.bookPage ? { book_page: entry.bookPage } : {}),
        ...(entry.pdfPage ? { pdf_page: entry.pdfPage } : {}),
        import_check: { confirmed: [...confirmed], reviewed: true },
      };
    const res = await resolveQueued(entry.id, action, item);
    if ("error" in res) {
      setError(res.error);
      setState("open");
    } else setState(action === "save" ? "saved" : "dismissed");
  }

  if (state === "saved" || state === "dismissed")
    return (
      <p className={`${card} text-sm text-muted`}>
        {String(result.obj.name || entry.name)}{" "}
        {state === "saved" ? "saved to Books and rules." : "set aside."}
      </p>
    );

  return (
    <article
      className={`${card} flex flex-col gap-3`}
      aria-label={String(result.obj.name || entry.name)}
    >
      <header className="flex flex-col">
        <h2 className="text-lg font-semibold">
          {String(result.obj.name || entry.name)}
        </h2>
        <p className="text-sm text-muted">
          {entry.kind === "spell"
            ? "Spell"
            : entry.kind === "magic_item"
              ? "Magic item"
              : "Stat block"}{" "}
          · {entry.book}
          {entry.bookPage
            ? ` · p. ${entry.bookPage}`
            : entry.pdfPage
              ? ` · PDF page ${entry.pdfPage}`
              : ""}
        </p>
      </header>

      {entry.image && (
        // A crop of the DM's own page: a data URL, so next/image has nothing to optimise.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={entry.image}
          alt={`The page this ${entry.kind === "spell" ? "spell" : entry.kind === "magic_item" ? "item" : "stat block"} was read from`}
          className="max-h-[60vh] w-full rounded-md border border-border bg-white object-contain object-top"
        />
      )}

      {entry.reads.picture?.startsWith("data:image/") && (
        <div className="flex items-center gap-3 text-sm">
          {/* The DM's own book art, kept on the queued row as a small data URL. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={entry.reads.picture}
            alt={`Picture found beside ${entry.name}`}
            className="size-16 shrink-0 rounded-md border border-border object-cover"
          />
          <p className="text-muted">
            Picture found beside it on the page. It goes on the entry when you
            save.
          </p>
        </div>
      )}

      {result.questions.length === 0 ? (
        <p className="text-sm text-good">Every check passes.</p>
      ) : (
        <ul className="flex flex-col gap-3" aria-label="Questions">
          {result.questions.map((q) => {
            const done = !q.fixOnly && confirmed.has(q.message);
            const current = valueOf(result.obj, q.field);
            return (
              <li key={q.message} className="flex flex-col gap-2 text-sm">
                <span className={done ? "text-muted" : "text-warn"}>
                  {q.message}
                </span>
                {q.choices?.length ? (
                  <span className="flex flex-wrap gap-2">
                    {q.choices.map((c, k) => (
                      <button
                        key={c.label}
                        type="button"
                        className={buttonQuiet}
                        onClick={() =>
                          setChosen((x) => ({ ...x, [q.message]: k }))
                        }
                      >
                        {c.label}
                      </button>
                    ))}
                  </span>
                ) : current !== null ? (
                  <span className="flex gap-2">
                    <input
                      className={input}
                      aria-label={`Value for: ${q.message}`}
                      defaultValue={overrides[q.field] ?? current}
                      onBlur={(e) => {
                        const v = e.target.value;
                        if (v !== current)
                          setOverrides((o) => ({ ...o, [q.field]: v }));
                      }}
                    />
                    {!q.fixOnly && (
                      <button
                        type="button"
                        className={buttonQuiet}
                        onClick={() =>
                          setConfirmed((s) => new Set(s).add(q.message))
                        }
                        disabled={done}
                      >
                        {done ? "Confirmed" : "Page says this"}
                      </button>
                    )}
                  </span>
                ) : q.fixOnly ? (
                  <button
                    type="button"
                    className={buttonQuiet}
                    onClick={() => setEditText(true)}
                  >
                    Fix it in the read text
                  </button>
                ) : (
                  <button
                    type="button"
                    className={buttonQuiet}
                    onClick={() =>
                      setConfirmed((s) => new Set(s).add(q.message))
                    }
                    disabled={done}
                  >
                    {done ? "Confirmed" : "Page says this"}
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {editText ? (
        <label className="flex flex-col gap-1 text-sm">
          <span className="font-medium">Text as read</span>
          <textarea
            className={`${input} min-h-60 py-2 font-mono sm:text-sm`}
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
        </label>
      ) : (
        <button
          type="button"
          className="self-start text-sm text-muted underline underline-offset-2"
          onClick={() => setEditText(true)}
        >
          Show the text as read
        </button>
      )}

      {error && <p className="text-sm text-bad">{error}</p>}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          className={button}
          disabled={open.length > 0 || state === "busy"}
          onClick={() => act("save")}
        >
          {open.length
            ? `${open.length} question${open.length > 1 ? "s" : ""} left`
            : "Save to Books and rules"}
        </button>
        <button
          type="button"
          className={buttonQuiet}
          disabled={state === "busy"}
          onClick={() => act("dismiss")}
        >
          Not a real entry
        </button>
      </div>
    </article>
  );
}
