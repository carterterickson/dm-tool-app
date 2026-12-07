"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { button, buttonQuiet, select, textarea } from "@/components/ui/styles";
import { loreTypeGroups } from "@/features/lore/registry";
import { BUDDY_TYPES, buddyHref, type Gap } from "./buddy";

/** Where free writing waits while the buddy page opens (too long for a URL). */
export const FREE_WRITE_KEY = "dm-tool:buddy-free-write";

/**
 * The Worldbuilding start screen (flows workshop Q19): "What's missing?" gaps first, full width,
 * then Pick a type and Free write side by side (Carter picked layout A "Stacked", Dec 7).
 */
export function BuddyStart({ base, gaps }: { base: string; gaps: Gap[] }) {
  return (
    <section aria-labelledby="buddy-h" className="flex flex-col gap-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="buddy-h" className="text-lg font-semibold tracking-tight">
          Worldbuild buddy
        </h2>
        <Link href={`${base}/rules`} className="text-sm text-accent underline">
          World rules
        </Link>
      </div>
      <div className="flex flex-col gap-3">
        <Gaps base={base} gaps={gaps} max={5} />
        <div className="grid gap-3 md:grid-cols-2">
          <PickType base={base} />
          <FreeWrite base={base} rows={4} />
        </div>
      </div>
    </section>
  );
}

const box = "flex w-full flex-col gap-3 rounded-lg border border-border bg-surface p-4";

function Gaps({ base, gaps, max }: { base: string; gaps: Gap[]; max: number }) {
  const [all, setAll] = useState(false);
  const shown = all ? gaps : gaps.slice(0, max);
  return (
    <div className={box} aria-labelledby="gaps-h">
      <div className="flex flex-col gap-0.5">
        <h3 id="gaps-h" className="font-semibold">What’s missing?</h3>
        <p className="text-sm text-muted">The most useful things to fill in next, best first.</p>
      </div>
      {gaps.length === 0 ? (
        <p className="text-sm">Nothing obvious. Pick a type or write freely to keep going.</p>
      ) : (
        <ul className="flex flex-col divide-y divide-border" aria-label="Gaps">
          {shown.map((g) => (
            <li key={g.key} className="flex flex-col gap-2 py-2.5 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
              <span className="flex min-w-0 flex-col">
                <span className="font-medium">{g.title}</span>
                <span className="text-sm text-muted">{g.why}</span>
              </span>
              <Link href={g.action.href ?? buddyHref(base, g.action)} className={`${buttonQuiet} self-start sm:self-center`}>
                {g.action.label}
              </Link>
            </li>
          ))}
        </ul>
      )}
      {gaps.length > max && (
        <button type="button" onClick={() => setAll((v) => !v)} className="self-start text-sm text-accent underline">
          {all ? "Show fewer" : `Show all ${gaps.length}`}
        </button>
      )}
    </div>
  );
}

function PickType({ base }: { base: string }) {
  const [type, setType] = useState("npc");
  const groups = loreTypeGroups(BUDDY_TYPES);
  return (
    <div className={box}>
      <div className="flex flex-col gap-0.5">
        <h3 className="font-semibold">Pick a type</h3>
        <p className="text-sm text-muted">Write your own or get 3 options that fit your world.</p>
      </div>
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
        <label className="flex flex-col gap-1 text-xs font-medium text-muted sm:flex-1">
          Type
          <select value={type} onChange={(e) => setType(e.target.value)} className={select}>
            {groups.map((g) => (
              <optgroup key={g.label} label={g.label}>
                {g.types.map((t) => (
                  <option key={t.key} value={t.key}>
                    {t.label}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </label>
        <Link href={buddyHref(base, { type })} className={button}>
          Start
        </Link>
      </div>
    </div>
  );
}

function FreeWrite({ base, rows }: { base: string; rows: number }) {
  const router = useRouter();
  const [text, setText] = useState("");
  const go = () => {
    try {
      sessionStorage.setItem(FREE_WRITE_KEY, text);
    } catch {}
    router.push(`${base}/idea?mode=write`);
  };
  return (
    <div className={box}>
      <div className="flex flex-col gap-0.5">
        <h3 className="font-semibold">Free write</h3>
        <p className="text-sm text-muted">Dump everything in your head. The app sorts it into entries for you to check.</p>
      </div>
      <label className="sr-only" htmlFor="free-write">
        Free writing
      </label>
      <textarea id="free-write" rows={rows} value={text} onChange={(e) => setText(e.target.value)} placeholder="A smuggler queen who owes the lighthouse keepers. Below the harbor, a drowned chapel…" className={textarea} />
      <button type="button" disabled={text.trim().length < 3} onClick={go} className={`${button} self-start`}>
        Sort into entries
      </button>
    </div>
  );
}
