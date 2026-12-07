"use client";

import { useState } from "react";

const OTHER = "__other";

/** Write `value` into the form's field `name` when that field is still empty. */
function fillEmpty(form: HTMLFormElement | null, name: string, value?: string) {
  const target = form?.elements.namedItem(name);
  if (value && target instanceof HTMLInputElement && !target.value.trim()) target.value = value;
}

/**
 * A dropdown with headed groups (Carter's rule: long lists are a grouped dropdown, never a chip row),
 * optional "Something else…" that swaps in a text box, and optional fill: picking an option writes a
 * matching value into another field of the same form when that field is still empty.
 */
export function GroupedSelect({
  id,
  name,
  label,
  groups,
  defaultValue = "",
  other,
  empty,
  fill,
  className = "",
}: {
  id?: string;
  name: string;
  label: string;
  groups: { label: string; options: string[] }[];
  defaultValue?: string;
  other?: boolean;
  empty?: string;
  fill?: { field: string; values: Record<string, string> };
  className?: string;
}) {
  const all = groups.flatMap((g) => g.options);
  const unknown = !!defaultValue && !all.includes(defaultValue);
  const [pick, setPick] = useState(unknown && other ? OTHER : defaultValue);
  const [own, setOwn] = useState(unknown ? defaultValue : "");
  const writing = pick === OTHER;
  return (
    <span className={`flex min-w-0 gap-2 ${className}`}>
      <select
        id={id}
        aria-label={label}
        name={writing ? undefined : name}
        value={pick}
        onChange={(e) => {
          setPick(e.target.value);
          if (fill) fillEmpty(e.currentTarget.form, fill.field, fill.values[e.target.value]);
        }}
        className="min-h-11 min-w-0 flex-1 rounded-md border border-border bg-surface px-2 text-base text-text sm:min-h-9 sm:text-sm"
      >
        {empty !== undefined && <option value="">{empty}</option>}
        {unknown && !other && <option>{defaultValue}</option>}
        {groups.map((g) => (
          <optgroup key={g.label} label={g.label}>
            {g.options.map((o) => (
              <option key={o}>{o}</option>
            ))}
          </optgroup>
        ))}
        {other && <option value={OTHER}>Something else…</option>}
      </select>
      {writing && (
        <input
          name={name}
          aria-label={`${label}: your own`}
          required
          maxLength={60}
          autoFocus
          value={own}
          onChange={(e) => setOwn(e.target.value)}
          placeholder="Your own kind"
          className="min-h-11 min-w-0 flex-1 rounded-md border border-border bg-surface px-3 text-base text-text sm:min-h-9 sm:text-sm"
        />
      )}
    </span>
  );
}
