"use client";

import Link from "next/link";
import { useState, useTransition, type ReactNode } from "react";
import { button, buttonQuiet, card, input, label, select } from "@/components/ui/styles";
import { formatCr, type MonsterData } from "@/features/compendium/monster";
import { CRS, ROLES, type Role } from "@/features/compendium/scaling";
import { StatBlock } from "@/features/compendium/stat-block";
import { draftMonster } from "./monster";
import { buildMonster, validateMonster, type Check, type Draft } from "./monster-draft";

/** AI monster draft tab in the homebrew workshop (F-12.08). `save` is the workshop's save-to-book box. */
export function MonsterAiTab({ ready, why, save, onEdit }: { ready: boolean; why?: string; save: (m: MonsterData) => ReactNode; onEdit: (m: MonsterData) => void }) {
  const [prompt, setPrompt] = useState("");
  const [cr, setCr] = useState(5);
  const [role, setRole] = useState<Role | "auto">("auto");
  const [change, setChange] = useState("");
  const [draft, setDraft] = useState<Draft | null>(null);
  const [monster, setMonster] = useState<MonsterData | null>(null);
  const [checks, setChecks] = useState<Check[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  if (!ready) {
    return (
      <p className="text-sm text-muted">
        {why ?? "AI is off."} <Link href="/ai" className="text-accent underline">AI settings</Link>
      </p>
    );
  }

  const run = (follow?: string) =>
    start(async () => {
      setError(null);
      const r = await draftMonster({ prompt: prompt || draft?.name || "monster", cr, role, previous: follow ? draft ?? undefined : undefined, change: follow });
      if (!r.ok) return setError(r.error);
      setDraft(r.draft);
      setMonster(r.monster);
      setChecks(r.checks);
      setChange("");
    });

  const reCr = (n: number) => {
    setCr(n);
    if (draft) {
      const m = buildMonster(draft, n);
      setMonster(m);
      setChecks(validateMonster(m, n));
    }
  };

  return (
    <div className="grid gap-4 lg:grid-cols-[20rem_1fr]" data-testid="monster-ai">
      <div className={`${card} flex flex-col gap-3`}>
        <label className={label}>
          Describe it in one line
          <textarea value={prompt} onChange={(e) => setPrompt(e.target.value)} maxLength={400} rows={3} placeholder="A swamp hag who steals voices" className={`${input} py-2`} />
        </label>
        <div className="grid grid-cols-2 gap-2">
          <label className={label}>
            Challenge rating
            <select value={cr} onChange={(e) => reCr(Number(e.target.value))} className={select}>
              {CRS.map((c) => <option key={c} value={c}>CR {formatCr(c)}</option>)}
            </select>
          </label>
          <label className={label}>
            Role
            <select value={role} onChange={(e) => setRole(e.target.value as Role | "auto")} className={select}>
              <option value="auto">AI picks</option>
              {(Object.keys(ROLES) as Role[]).map((r) => <option key={r} value={r}>{ROLES[r].label}</option>)}
            </select>
          </label>
        </div>
        <button type="button" onClick={() => run()} disabled={pending || prompt.trim().length < 3} className={button}>
          {pending ? "Drafting…" : draft ? "Draft a new one" : "Draft it"}
        </button>
        {error && <p role="alert" className="text-sm text-bad">{error}</p>}
        {draft && (
          <>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (change.trim()) run(change.trim());
              }}
              className="flex flex-col gap-2 border-t border-border pt-3"
            >
              <label className={label}>
                Change one thing
                <input value={change} onChange={(e) => setChange(e.target.value)} maxLength={300} placeholder="Make it undead · add a lair action" className={input} />
              </label>
              <button type="submit" disabled={pending || !change.trim()} className={buttonQuiet}>Change it</button>
            </form>
            {monster && (
              <button type="button" onClick={() => onEdit(monster)} className={buttonQuiet}>Edit every field</button>
            )}
            {monster && save(monster)}
          </>
        )}
      </div>
      <div className="flex flex-col gap-3">
        {draft && <p className="text-sm italic text-muted">{draft.look}</p>}
        {checks.length > 0 && (
          <ul aria-label="Balance check" className="flex flex-wrap gap-1 text-xs">
            {checks.map((c) => (
              <li key={c.label} className={`rounded border px-2 py-1 ${c.ok ? "border-border text-muted" : "border-bad text-bad"}`}>
                {c.ok ? "✓" : "!"} {c.label} {c.value} <span className="opacity-70">(target {c.target})</span>
              </li>
            ))}
          </ul>
        )}
        {monster ? <StatBlock m={monster} /> : <p className="text-sm text-muted">The AI writes the name, look and moves. The numbers come from the stats-by-CR targets, so it&apos;s balanced for its CR. Change the CR any time; no new AI call.</p>}
      </div>
    </div>
  );
}
