"use client";

import { useId } from "react";
import { input, select, textarea } from "@/components/ui/styles";
import type { Field } from "./catalog";
import { RefPictures } from "./ref-pictures";

/** One field of a card. Chips for 2-3 options, a dropdown for more (Carter's rule). */
export function FieldInput({ field, value, onChange, worldId }: { field: Field; value: string; onChange: (v: string) => void; worldId?: string }) {
  const id = useId();
  const label = (
    <label htmlFor={id} className="text-sm font-medium">
      {field.label}
    </label>
  );
  if (field.kind === "chips") {
    return (
      <fieldset className="flex flex-col gap-1.5">
        <legend className="mb-1.5 text-sm font-medium">{field.label}</legend>
        <div className="flex flex-wrap gap-2">
          {field.options!.map((o) => {
            const on = value === o.value;
            return (
              <button
                key={o.value}
                type="button"
                aria-pressed={on}
                onClick={() => onChange(on ? "" : o.value)}
                className={`min-h-11 rounded-full border px-4 text-sm font-medium sm:min-h-9 ${on ? "border-accent bg-accent text-accent-text" : "border-border bg-surface hover:bg-surface-2"}`}
              >
                {o.label}
              </button>
            );
          })}
        </div>
        {field.hint && <p className="text-xs text-muted">{field.hint}</p>}
      </fieldset>
    );
  }
  if (field.kind === "select") {
    return (
      <div className="flex flex-col gap-1">
        {label}
        <select id={id} className={select} value={value} onChange={(e) => onChange(e.target.value)}>
          <option value="">Choose…</option>
          {field.options!.map((o) => (
            <option key={o.value} value={o.label}>
              {o.label}
            </option>
          ))}
        </select>
      </div>
    );
  }
  if (field.kind === "colors") return <ColorRows field={field} value={value} onChange={onChange} />;
  if (field.kind === "pictures") return worldId ? <RefPictures field={field} value={value} onChange={onChange} worldId={worldId} /> : null;
  return (
    <div className="flex flex-col gap-1">
      {label}
      {field.kind === "long" ? (
        <textarea id={id} rows={3} className={textarea} value={value} placeholder={field.hint} onChange={(e) => onChange(e.target.value)} maxLength={4000} />
      ) : (
        <input id={id} className={input} value={value} placeholder={field.hint} onChange={(e) => onChange(e.target.value)} maxLength={400} />
      )}
    </div>
  );
}

type Row = { hex: string; where: string };
const parse = (v: string): Row[] =>
  v
    .split("\n")
    .map((l) => l.match(/^(#[0-9a-f]{6})\s*(.*)$/i))
    .flatMap((m) => (m ? [{ hex: m[1].toLowerCase(), where: m[2] }] : []));
// Keep the text as typed (a trailing space included), or a space can never be typed.
const print = (rows: Row[]) => rows.map((r) => (r.where ? `${r.hex} ${r.where}` : r.hex)).join("\n");

/** Up to five colour swatches, each with where it goes. Saved as "#hex where" lines. */
function ColorRows({ field, value, onChange }: { field: Field; value: string; onChange: (v: string) => void }) {
  const rows = parse(value);
  const set = (i: number, r: Partial<Row>) => onChange(print(rows.map((x, j) => (j === i ? { ...x, ...r } : x))));
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-1 text-sm font-medium">{field.label}</legend>
      {rows.map((r, i) => (
        <div key={i} className="flex items-center gap-2">
          <input type="color" aria-label={`Colour ${i + 1}`} value={r.hex} onChange={(e) => set(i, { hex: e.target.value })} className="h-11 w-12 shrink-0 cursor-pointer rounded-md border border-border bg-surface p-1 sm:h-9" />
          <input aria-label={`Where colour ${i + 1} goes`} className={input} value={r.where} placeholder="Where it goes: coat, eyes, runes" onChange={(e) => set(i, { where: e.target.value })} maxLength={80} />
          <button type="button" aria-label={`Remove colour ${i + 1}`} onClick={() => onChange(print(rows.filter((_, j) => j !== i)))} className="min-h-11 shrink-0 rounded-md px-2 text-muted hover:text-text sm:min-h-9">
            ✕
          </button>
        </div>
      ))}
      {rows.length < 5 && (
        <button type="button" onClick={() => onChange(print([...rows, { hex: "#6b6b6b", where: "" }]))} className="self-start text-sm font-medium text-accent hover:underline">
          + Add a colour
        </button>
      )}
    </fieldset>
  );
}
