"use client";

import { useState } from "react";
import { buttonQuiet, input } from "@/components/ui/styles";
import { ANCESTRIES, ANY_FILTERS, CLASSES, GENDERS, hasNameRoll, nameKind, randomName, type CultureSample, type Gender, type NameFilters } from "./generators";

export function DiceIcon({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden>
      <rect x="2" y="2" width="12" height="12" rx="2.5" />
      <circle cx="5.5" cy="5.5" r="1" fill="currentColor" stroke="none" />
      <circle cx="10.5" cy="10.5" r="1" fill="currentColor" stroke="none" />
      <circle cx="8" cy="8" r="1" fill="currentColor" stroke="none" />
    </svg>
  );
}

const small = `${input} min-h-9 py-1 sm:text-sm`;

/**
 * Random name button. People get Gender, Ancestry (plus the world's own cultures) and Class
 * filters. The last few rolls stay as buttons so the DM can go back to one they liked.
 */
export function NameRoller({ type, cultures = [], onRoll }: { type: string; cultures?: CultureSample[]; onRoll: (name: string) => void }) {
  const [f, setF] = useState<NameFilters>(ANY_FILTERS);
  const [recent, setRecent] = useState<string[]>([]);
  const kind = nameKind(type);
  if (!kind || !hasNameRoll(type)) return null;
  const roll = () => {
    // Up to a few tries for a name that isn't one of the last rolls.
    let name = randomName(type, f, Math.random, cultures);
    for (let i = 0; i < 6 && name && recent.includes(name); i++) name = randomName(type, f, Math.random, cultures);
    if (!name) return;
    onRoll(name);
    setRecent((r) => [name, ...r.filter((x) => x !== name)].slice(0, 6));
  };
  return (
    <div className="flex flex-col gap-2 rounded-lg border border-dashed border-border p-3" role="group" aria-label="Generator">
      <div className="flex flex-wrap items-end gap-2">
        {kind === "person" && (
          <>
            <label className="flex min-w-28 flex-1 flex-col gap-1 text-xs font-medium text-muted">
              Gender
              <select value={f.gender} onChange={(e) => setF({ ...f, gender: e.target.value as Gender })} className={small}>
                {GENDERS.map((g) => (
                  <option key={g.value} value={g.value}>
                    {g.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex min-w-32 flex-1 flex-col gap-1 text-xs font-medium text-muted">
              Ancestry
              <select value={f.ancestry} onChange={(e) => setF({ ...f, ancestry: e.target.value })} className={small}>
                <option value="any">Any</option>
                <optgroup label="Common">
                  {Object.entries(ANCESTRIES).map(([k, a]) => (
                    <option key={k} value={k}>
                      {a.label}
                    </option>
                  ))}
                </optgroup>
                {cultures.length > 0 && (
                  <optgroup label="Your cultures">
                    {cultures.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </optgroup>
                )}
              </select>
            </label>
            <label className="flex min-w-28 flex-1 flex-col gap-1 text-xs font-medium text-muted">
              Class
              <select value={f.klass} onChange={(e) => setF({ ...f, klass: e.target.value })} className={small}>
                <option value="">Any (no title)</option>
                {CLASSES.map((c) => (
                  <option key={c} value={c}>
                    {c[0].toUpperCase() + c.slice(1)}
                  </option>
                ))}
              </select>
            </label>
          </>
        )}
        <button type="button" onClick={roll} className={`${buttonQuiet} min-h-9`}>
          <DiceIcon />
          {recent.length ? "Another" : "Random name"}
        </button>
      </div>
      {recent.length > 1 && (
        <div className="flex flex-wrap items-center gap-1.5 text-sm" role="group" aria-label="Earlier rolls">
          <span className="text-xs text-muted">Earlier:</span>
          {recent.slice(1).map((n) => (
            <button key={n} type="button" onClick={() => onRoll(n)} className="rounded-md px-1.5 py-0.5 text-accent underline-offset-2 hover:underline">
              {n}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/** A small dice button that sets a form field by name (the full form's inputs are uncontrolled). */
export function FieldRoll({ field, label, roll }: { field: string; label: string; roll: () => string | null }) {
  return (
    <button
      type="button"
      aria-label={`Random ${label.toLowerCase()}`}
      title={`Random ${label.toLowerCase()}`}
      onClick={(e) => {
        const el = e.currentTarget.form?.elements.namedItem(field);
        const v = roll();
        if (v && (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement)) {
          el.value = v;
          el.dispatchEvent(new Event("input", { bubbles: true }));
        }
      }}
      className="grid size-7 place-items-center rounded-md text-muted hover:bg-surface-2 hover:text-text"
    >
      <DiceIcon size={14} />
    </button>
  );
}

/** A feather quill: marks "write it with AI" buttons. */
export function QuillIcon({ size = 16, className = "" }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden className={className}>
      <path d="M14 2c-4.5.3-8 3.4-9.2 8.3L4 14" />
      <path d="M14 2c-.4 3.6-2.4 6.6-5.6 7.6L5.4 10" />
      <path d="M10.6 5.2 7.4 8.4" />
    </svg>
  );
}
