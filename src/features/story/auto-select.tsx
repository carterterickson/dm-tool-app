"use client";

/** A select that submits its form on change. */
export function AutoSelect({ name, value, options, label, placeholder }: { name: string; value: string; options: readonly string[]; label: string; placeholder?: string }) {
  return (
    <select
      name={name}
      defaultValue={value}
      aria-label={label}
      onChange={(e) => e.currentTarget.form?.requestSubmit()}
      className="min-h-8 rounded border border-border bg-surface px-1 text-base text-text sm:text-xs"
    >
      {placeholder !== undefined && <option value="">{placeholder}</option>}
      {options.map((o) => (
        <option key={o}>{o}</option>
      ))}
    </select>
  );
}
