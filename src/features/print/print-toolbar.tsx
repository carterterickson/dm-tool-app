"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { button, buttonQuiet, input } from "@/components/ui/styles";
import { PRINT_KINDS, type PrintKind } from "./cards";

/** Screen-only controls: what to print and which entries (hidden on paper). */
export function PrintToolbar({
  base,
  backHref,
  kind,
  options,
  chosen,
  spells,
}: {
  base: string;
  backHref: string;
  kind: PrintKind;
  options: { id: string; name: string }[];
  chosen: string[];
  spells: string;
}) {
  const router = useRouter();
  const [pick, setPick] = useState(new Set(chosen.length ? chosen : options.map((o) => o.id)));
  const [spellText, setSpellText] = useState(spells);
  const apply = (ids: Set<string>) => {
    const p = new URLSearchParams({ kind });
    if (ids.size !== options.length) p.set("ids", [...ids].join(","));
    router.replace(`${base}?${p}`);
  };
  const current = PRINT_KINDS.find((k) => k.key === kind)!;
  return (
    <div className="flex flex-col gap-3 border-b border-border bg-surface px-4 py-4 print:hidden">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-3">
          <Link href={backHref} className="text-sm text-muted hover:underline">
            ← Worldbuilding
          </Link>
          <h1 className="text-xl font-semibold tracking-tight">Print table aids</h1>
        </div>
        <button type="button" className={button} onClick={() => window.print()}>
          Print
        </button>
      </div>
      <nav aria-label="What to print" className="flex flex-wrap gap-1">
        {PRINT_KINDS.map((k) => (
          <Link key={k.key} href={`${base}?kind=${k.key}`} aria-current={k.key === kind ? "page" : undefined} className={`rounded-full border px-3 py-1 text-sm ${k.key === kind ? "border-accent bg-accent-soft" : "border-border text-muted hover:text-text"}`}>
            {k.label}
          </Link>
        ))}
      </nav>
      <p className="text-sm text-muted">{current.blurb}</p>
      {kind === "spells" ? (
        <form
          className="flex flex-wrap gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            router.replace(`${base}?${new URLSearchParams({ kind, spells: spellText })}`);
          }}
        >
          <label className="flex min-w-60 flex-1 flex-col gap-1 text-sm font-medium">
            Spell names, comma separated
            <input className={input} value={spellText} onChange={(e) => setSpellText(e.target.value)} placeholder="Shield, Cure Wounds, Fireball" />
          </label>
          <button className={`${buttonQuiet} self-end`}>Show cards</button>
        </form>
      ) : options.length > 0 ? (
        <fieldset className="flex flex-wrap gap-x-4 gap-y-1">
          <legend className="sr-only">Which to print</legend>
          {options.map((o) => (
            <label key={o.id} className="flex min-h-9 items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={pick.has(o.id)}
                onChange={(e) => {
                  const next = new Set(pick);
                  if (e.target.checked) next.add(o.id);
                  else next.delete(o.id);
                  setPick(next);
                  apply(next);
                }}
                className="size-4 accent-[var(--accent)]"
              />
              {o.name}
            </label>
          ))}
        </fieldset>
      ) : (
        <p className="text-sm">Nothing to print yet.</p>
      )}
    </div>
  );
}
