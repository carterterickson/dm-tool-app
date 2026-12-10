"use client";

import { setEntityStatus } from "./actions";

/** Status dropdown that saves on change. */
export function StatusSelect({ id, value, options, label }: { id: string; value: string; options: string[]; label: string }) {
  return (
    <form action={setEntityStatus}>
      <input type="hidden" name="id" value={id} />
      <select
        name="status"
        defaultValue={value}
        aria-label={label}
        onChange={(e) => e.currentTarget.form?.requestSubmit()}
        className="min-h-11 rounded-md border border-border bg-surface px-2 text-base text-text sm:min-h-9 sm:text-sm"
      >
        {options.map((o) => (
          <option key={o}>{o}</option>
        ))}
      </select>
    </form>
  );
}
