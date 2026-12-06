"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { button, buttonQuiet, card, input, label, select } from "@/components/ui/styles";
import { getSrdEntry, saveHomebrew } from "@/features/library/actions";
import type { MonsterData } from "./monster";
import { CR_TABLE, CRS, quickMonster, ROLES, scaleMonster, type Role } from "./scaling";
import { StatBlock } from "./stat-block";
import { HomebrewImport, ItemEditor, MonsterEditor, SpellEditor, type PreviewEntry } from "./homebrew-editors";
import { formatCr } from "./monster";
import { MonsterAiTab } from "@/features/ai/monster-ai-tab";

export type WorkshopTab = "build" | "ai" | "quick" | "scale" | "spell" | "item" | "import" | "table";
type Tab = WorkshopTab;

/**
 * Homebrew workshop: build or copy a monster, spell or item (F-12.02), the quick monster
 * builder, scale-by-CR and the stats-by-CR table (F-12.04), and JSON import.
 */
export function MonsterWorkshop({
  preview = false,
  sample,
  start = "build",
  copied,
  entries,
  ai,
}: {
  /** AI monster drafts (F-12.08): whether the feature can run right now. */
  ai?: { ready: boolean; why?: string };
  preview?: boolean;
  sample?: MonsterData;
  start?: Tab;
  /** An entry to copy and modify, from the Library's "Copy and modify" link. */
  copied?: { kind: "creature" | "spell" | "magic_item"; data: Record<string, unknown> } | null;
  entries?: PreviewEntry[];
}) {
  const [tab, setTab] = useState<Tab>(start);
  const [edited, setEdited] = useState<MonsterData | null>(null);
  return (
    <div className="flex flex-col gap-4">
      <WorkshopPicker tab={tab} setTab={setTab} />
      {tab === "build" && <MonsterEditor key={edited ? edited.name : "build"} ai={ai} preview={preview} entries={entries} copied={edited ?? (copied?.kind === "creature" ? (copied.data as MonsterData) : null)} />}
      {tab === "ai" && (
        <MonsterAiTab
          ready={ai?.ready ?? false}
          why={ai?.why}
          save={(m) => <Save monster={m} preview={preview} />}
          onEdit={(m) => {
            setEdited(m);
            setTab("build");
          }}
        />
      )}
      {tab === "spell" && <SpellEditor ai={ai} preview={preview} entries={entries} copied={copied?.kind === "spell" ? copied.data : null} />}
      {tab === "item" && <ItemEditor ai={ai} preview={preview} entries={entries} copied={copied?.kind === "magic_item" ? copied.data : null} />}
      {tab === "import" && <HomebrewImport preview={preview} />}
      {tab === "quick" && <Quick preview={preview} />}
      {tab === "scale" && <Scale preview={preview} sample={sample} />}
      {tab === "table" && <CrTable />}
    </div>
  );
}

const MAKE = [
  ["build", "Monster", "A creature with a stat block"],
  ["spell", "Spell", "A spell for players or villains"],
  ["item", "Item or weapon", "Magic items, weapons and armor"],
] as const;

const TOOLS: [Tab, string][] = [
  ["ai", "AI draft of a monster"],
  ["quick", "Quick monster from a role"],
  ["scale", "Scale a monster by CR"],
  ["import", "Import from JSON or pasted text"],
  ["table", "Stats by CR table"],
];

/** "What are you making?" as three big choices, with the other tools in one dropdown. */
function WorkshopPicker({ tab, setTab }: { tab: Tab; setTab: (t: Tab) => void }) {
  const tool = TOOLS.some(([k]) => k === tab) ? tab : "";
  return (
    <div className="flex flex-col gap-3">
      <div role="group" aria-label="What are you making?" className="grid grid-cols-3 gap-2">
        {MAKE.map(([k, title, hint]) => (
          <button
            key={k}
            type="button"
            aria-pressed={tab === k}
            onClick={() => setTab(k)}
            className={`flex min-h-16 flex-col items-start justify-center gap-0.5 rounded-lg border px-3 py-2 text-left transition ${tab === k ? "border-accent bg-accent-soft ring-1 ring-accent" : "border-border bg-surface hover:bg-surface-2"}`}
          >
            <span className="text-base font-semibold">{title}</span>
            <span className="hidden text-xs text-muted sm:block">{hint}</span>
          </button>
        ))}
      </div>
      <label className="flex items-center gap-2 text-sm text-muted">
        <span className="shrink-0">Other tools</span>
        <span className="min-w-0 flex-1 sm:max-w-xs">
        <select value={tool} onChange={(e) => e.target.value && setTab(e.target.value as Tab)} className={select}>
          <option value="">Pick one…</option>
          {TOOLS.map(([k, l]) => (
            <option key={k} value={k}>
              {l}
            </option>
          ))}
        </select>
        </span>
      </label>
    </div>
  );
}

function CrPick({ id, value, onChange }: { id: string; value: number; onChange: (n: number) => void }) {
  return (
    <select id={id} value={value} onChange={(e) => onChange(Number(e.target.value))} className={select}>
      {CRS.map((c) => (
        <option key={c} value={c}>
          CR {formatCr(c)}
        </option>
      ))}
    </select>
  );
}

function Quick({ preview }: { preview: boolean }) {
  const [name, setName] = useState("Bog hag");
  const [cr, setCr] = useState(3);
  const [role, setRole] = useState<Role>("controller");
  const [signature, setSignature] = useState("Choking mud");
  const m = quickMonster({ name, cr, role, signature });
  return (
    <div className="grid gap-4 lg:grid-cols-[18rem_1fr]">
      <div className={`${card} flex flex-col gap-3`}>
        <label className={label}>
          Name
          <input value={name} onChange={(e) => setName(e.target.value)} className={input} />
        </label>
        <label className={label} htmlFor="q-cr">
          Challenge rating
        </label>
        <CrPick id="q-cr" value={cr} onChange={setCr} />
        <fieldset className="flex flex-col gap-1">
          <legend className="mb-1 text-sm font-medium">Role</legend>
          {(Object.keys(ROLES) as Role[]).map((r) => (
            <label key={r} className="flex min-h-9 items-center gap-2 text-sm">
              <input type="radio" name="role" checked={role === r} onChange={() => setRole(r)} />
              <span className="font-medium">{ROLES[r].label}</span>
              <span className="text-muted">{ROLES[r].hint}</span>
            </label>
          ))}
        </fieldset>
        <label className={label}>
          Signature move
          <input value={signature} onChange={(e) => setSignature(e.target.value)} className={input} />
        </label>
        <Save monster={m} preview={preview} />
      </div>
      <StatBlock m={m} />
    </div>
  );
}

function Scale({ preview, sample }: { preview: boolean; sample?: MonsterData }) {
  const [query, setQuery] = useState(sample?.name ?? "");
  const [base, setBase] = useState<MonsterData | null>(sample ?? null);
  // Start three steps up, on a whole CR the picker offers (a CR 1/4 base starts at 3, not 3.25).
  const [target, setTarget] = useState(sample?.challenge_rating ? Math.min(30, Math.floor(sample.challenge_rating) + 3) : 5);
  const [msg, setMsg] = useState("");
  const [pending, start] = useTransition();
  const find = () =>
    start(async () => {
      if (preview) return setMsg("Preview: the SRD lookup runs on the real page.");
      const hit = await getSrdEntry("creature", query);
      setMsg(hit ? "" : `No SRD creature named "${query}".`);
      setBase(hit as MonsterData | null);
    });
  const scaled = base ? scaleMonster(base, target) : null;
  return (
    <div className="flex flex-col gap-4">
      <div className={`${card} flex flex-wrap items-end gap-2`}>
        <label className={`${label} min-w-0 flex-1`}>
          SRD creature
          <input value={query} onChange={(e) => setQuery(e.target.value)} onKeyDown={(e) => e.key === "Enter" && find()} placeholder="Ogre" className={input} />
        </label>
        <button type="button" onClick={find} disabled={pending || !query.trim()} className={buttonQuiet}>
          Find
        </button>
        <span className="flex flex-col gap-1">
          <label className="text-sm font-medium" htmlFor="s-cr">
            Scale to
          </label>
          <CrPick id="s-cr" value={target} onChange={setTarget} />
        </span>
      </div>
      {msg && (
        <p role="status" className="text-sm text-muted">
          {msg}
        </p>
      )}
      {scaled && (
        <div className="grid gap-4 lg:grid-cols-[18rem_1fr]">
          <div className={`${card} flex flex-col gap-3`}>
            <table className="w-full text-sm" aria-label="What changes">
              <tbody>
                {scaled.diff.slice(0, 6).map((d) => (
                  <tr key={d.label} className="border-b border-border last:border-0">
                    <th scope="row" className="py-1 pr-2 text-left font-medium text-muted">
                      {d.label}
                    </th>
                    <td className="py-1 text-right">{d.from ? `${d.from} → ${d.to}` : d.to}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {scaled.diff[6] && (
              <p className="text-xs text-muted">
                <span className="font-semibold text-text">{scaled.diff[6].label}:</span> {scaled.diff[6].to}
              </p>
            )}
            <Save monster={{ ...scaled.monster, name: `${scaled.monster.name} (CR ${formatCr(target)})` }} preview={preview} />
          </div>
          <StatBlock m={scaled.monster} />
        </div>
      )}
    </div>
  );
}

function Save({ monster, preview }: { monster: MonsterData; preview: boolean }) {
  const [msg, setMsg] = useState<{ text: string; href?: string } | null>(null);
  const [pending, start] = useTransition();
  const save = () =>
    start(async () => {
      if (preview) return setMsg({ text: `Preview: would save ${monster.name} to Homebrew.` });
      const r = await saveHomebrew("creature", monster);
      setMsg("error" in r ? { text: r.error } : { text: `Saved ${monster.name} to Homebrew.`, href: `/library/e/${r.id}` });
    });
  return (
    <div className="flex flex-col gap-2 border-t border-border pt-3">
      <button type="button" onClick={save} disabled={pending} className={button}>
        Save to Homebrew
      </button>
      {msg && (
        <p role="status" className="text-sm text-muted">
          {msg.text}{" "}
          {msg.href && (
            <Link href={msg.href} className="text-accent hover:underline">
              Open it
            </Link>
          )}
        </p>
      )}
    </div>
  );
}

function CrTable() {
  return (
    <div className="overflow-x-auto rounded-lg border border-border">
      <table className="w-full min-w-[34rem] text-sm" aria-label="Stats by CR">
        <thead className="bg-surface-2 text-left text-xs text-muted uppercase">
          <tr>
            {["CR", "Prof", "AC", "HP", "To hit", "Dmg/round", "Save DC", "XP"].map((h) => (
              <th key={h} scope="col" className="px-2 py-1.5 font-semibold">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {CR_TABLE.map((r) => (
            <tr key={r.cr} className="border-t border-border">
              <th scope="row" className="px-2 py-1 text-left font-semibold">
                {r.label}
              </th>
              <td className="px-2 py-1">+{r.prof}</td>
              <td className="px-2 py-1">{r.ac}</td>
              <td className="px-2 py-1">{r.hp}</td>
              <td className="px-2 py-1">+{r.attack}</td>
              <td className="px-2 py-1">{r.damage}</td>
              <td className="px-2 py-1">{r.dc}</td>
              <td className="px-2 py-1">{r.xp.toLocaleString("en-US")}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="p-2 text-xs text-muted">Rule-of-thumb targets for building and scaling, not official numbers.</p>
    </div>
  );
}
