"use client";

import { useMemo, useState } from "react";
import { button, input } from "@/components/ui/styles";
import { formatCr } from "@/features/compendium/monster";
import { PACKS, getPack } from "./index";

const SAMPLE: Record<string, string> = {
  "rules-light": "Bog Hag\nLevel 3\nHP 22\nDefense 14\nInit +2\nClaw +5 (1d8+2)\nCurse: the target can't heal until dawn.",
  dnd5e: "Marsh Wyrd\nLarge Fey, Neutral Evil\nAC 15 Initiative +3 (13)\nHP 85 (10d10 + 30)\nSpeed 20 ft., Fly 40 ft.\nCR 1/2 (XP 100; PB +2)\nACTIONS\nClaw. Melee Attack Roll: +5, reach 5 ft. Hit: 8 (1d10 + 3) Slashing damage.",
};

/** Try a system pack: paste a stat block, see what it reads, check encounter difficulty (F-12.06). */
export function PackWorkbench({ defaultPack, partyLevels }: { defaultPack?: string; partyLevels: number[] }) {
  const [packId, setPackId] = useState(getPack(defaultPack).id);
  const pack = getPack(packId);
  const [text, setText] = useState(SAMPLE[pack.id] ?? "");
  const [count, setCount] = useState(2);
  const [levels, setLevels] = useState(partyLevels.length ? partyLevels.join(", ") : "3, 3, 3, 3, 3, 3");
  const [rollText, setRollText] = useState("");
  const sb = useMemo(() => pack.parseText(text), [pack, text]);
  const party = levels
    .split(/[,\s]+/)
    .map(Number)
    .filter((n) => Number.isFinite(n) && n > 0);
  const enc = pack.encounter(party, Array(Math.max(0, count)).fill(sb));

  return (
    <div className="flex flex-col gap-4">
      <div role="radiogroup" aria-label="Game system" className="grid gap-2 sm:grid-cols-2">
        {PACKS.map((p) => (
          <button
            key={p.id}
            type="button"
            role="radio"
            aria-checked={p.id === packId}
            onClick={() => {
              setPackId(p.id);
              setText(SAMPLE[p.id] ?? "");
              setRollText("");
            }}
            className={`flex flex-col items-start gap-0.5 rounded-lg border p-3 text-left ${p.id === packId ? "border-accent bg-accent-soft" : "border-border bg-surface"}`}
          >
            <span className="font-medium">{p.name}</span>
            <span className="text-sm text-muted">{p.blurb}</span>
          </button>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <label className="flex flex-col gap-1 text-sm font-medium">
          Paste a stat block
          <textarea value={text} onChange={(e) => setText(e.target.value)} rows={9} className={`${input} py-2 font-mono sm:text-sm`} />
        </label>

        <div className="flex flex-col gap-2 rounded-lg border border-border bg-surface p-4">
          <div className="flex items-baseline justify-between gap-2">
            <h3 className="text-lg font-semibold">{sb.name}</h3>
            <span className="text-sm text-muted">
              {sb.rankLabel} {sb.rank === null ? "?" : pack.id === "dnd5e" ? formatCr(sb.rank) : sb.rank}
            </span>
          </div>
          <dl className="grid grid-cols-3 gap-2 text-center">
            {[
              [pack.defenseLabel, sb.defense],
              ["HP", sb.hp],
              ["Init", sb.initBonus >= 0 ? `+${sb.initBonus}` : sb.initBonus],
            ].map(([k, v]) => (
              <div key={String(k)} className="rounded-md bg-surface-2 py-1.5">
                <dt className="text-xs text-muted">{k}</dt>
                <dd className={`font-mono text-lg ${v === null ? "text-bad" : ""}`}>{v ?? "?"}</dd>
              </div>
            ))}
          </dl>
          {sb.attacks.length > 0 && (
            <ul className="flex flex-col gap-1 text-sm">
              {sb.attacks.map((a, i) => (
                <li key={i} className="flex flex-wrap items-center gap-2">
                  <span className="font-medium">{a.name}</span>
                  {a.bonus !== null && <span className="font-mono">{a.bonus >= 0 ? `+${a.bonus}` : a.bonus}</span>}
                  {a.damage && <span className="font-mono text-muted">{a.damage}</span>}
                  {a.bonus !== null && (
                    <button type="button" className="text-accent underline" onClick={() => setRollText(`${a.name}: ${pack.check(a.bonus!, Math.random).text}`)}>
                      Roll
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
          {rollText && <p className="rounded-md bg-accent-soft px-2 py-1 font-mono text-sm">{rollText}</p>}
          {sb.missing.length > 0 && <p className="text-sm text-warn">Couldn’t read: {sb.missing.join(", ")}. Check the source.</p>}
        </div>
      </div>

      <div className="flex flex-col gap-3 rounded-lg border border-border bg-surface p-4">
        <h3 className="eyebrow">Encounter check</h3>
        <div className="flex flex-wrap items-end gap-3">
          <label className="flex flex-1 flex-col gap-1 text-sm font-medium">
            Party levels
            <input className={input} value={levels} onChange={(e) => setLevels(e.target.value)} />
          </label>
          <label className="flex w-28 flex-col gap-1 text-sm font-medium">
            How many
            <input className={input} type="number" min={0} max={30} value={count} onChange={(e) => setCount(Number(e.target.value))} />
          </label>
          <button type="button" className={button} onClick={() => setCount((c) => c + 1)}>
            Add one
          </button>
        </div>
        <div className="flex flex-col gap-1">
          <p>
            <span className="text-2xl font-semibold">{enc.difficulty}</span>{" "}
            <span className="text-sm text-muted">
              ({enc.spent.toLocaleString("en-US")} {pack.id === "dnd5e" ? "XP" : "levels"} of foes)
            </span>
          </p>
          <div className="h-2 overflow-hidden rounded-full bg-surface-2" aria-hidden>
            <div className="h-full rounded-full bg-accent" style={{ width: `${Math.round(enc.scale * 100)}%` }} />
          </div>
          <p className="text-sm text-muted">
            {enc.budgets.map(([n, v]) => `${n} ${v.toLocaleString("en-US")}`).join(" · ")}. {enc.note}
          </p>
        </div>
      </div>
    </div>
  );
}
