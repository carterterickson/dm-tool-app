"use client";

import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { select } from "./styles";

export type FilterOption = {
  value: string;
  label: string;
  count?: number;
  /** Go here when picked. Without it, `onChange` gets the value. */
  href?: string;
};
export type FilterGroup = { label?: string; options: FilterOption[] };

const text = (o: FilterOption) => (o.count === undefined ? o.label : `${o.label} (${o.count})`);

/**
 * A filter as a dropdown (replaces rows of filter chips). Options sit in named groups, so a
 * long list stays easy to scan, and phones get their own picker. Options with an `href`
 * navigate; the rest call `onChange`.
 */
export function FilterSelect({
  label,
  groups,
  value,
  onChange,
  name,
  hideLabel = false,
  className = "",
}: {
  label: string;
  groups: FilterGroup[];
  value: string;
  onChange?: (value: string) => void;
  /** Field name, when the dropdown sits in a GET form. */
  name?: string;
  /** In a toolbar: the label is read out but not shown, so the first option must say what it filters. */
  hideLabel?: boolean;
  className?: string;
}) {
  const router = useRouter();
  const id = useId();
  // Shows the pick at once while the next page loads; follows `value` when it changes.
  const [cur, setCur] = useState(value);
  const [prev, setPrev] = useState(value);
  if (value !== prev) {
    setPrev(value);
    setCur(value);
  }
  const all = groups.flatMap((g) => g.options);
  const on = cur !== "" && all.some((o) => o.value === cur);
  return (
    <div className={`flex min-w-0 flex-col gap-1 ${className}`}>
      <label htmlFor={id} className={hideLabel ? "sr-only" : "text-xs font-medium text-muted"}>
        {label}
      </label>
      <select
        id={id}
        name={name}
        value={cur}
        data-active={on || undefined}
        onChange={(e) => {
          setCur(e.target.value);
          const next = all.find((o) => o.value === e.target.value);
          if (next?.href) router.push(next.href, { scroll: false });
          else onChange?.(e.target.value);
        }}
        className={`${select} cursor-pointer data-[active]:border-accent data-[active]:bg-accent-soft`}
      >
        {groups.map((g, i) =>
          g.label ? (
            <optgroup key={g.label} label={g.label}>
              {g.options.map((o) => (
                <option key={o.value} value={o.value}>
                  {text(o)}
                </option>
              ))}
            </optgroup>
          ) : (
            g.options.map((o) => (
              <option key={`${i}-${o.value}`} value={o.value}>
                {text(o)}
              </option>
            ))
          ),
        )}
      </select>
    </div>
  );
}
