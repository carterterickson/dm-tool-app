"use client";

import Link from "next/link";
import { checkBalance, FAIR_STEPS, type Balance, type MonsterStats, type Verdict } from "./balance";
import { formatCr, signed, type MonsterData } from "./monster";

const WORD: Record<Verdict, string> = { weak: "Weak", fair: "Fair", strong: "Strong" };
const TONE: Record<Verdict, string> = { weak: "text-warn", fair: "text-good", strong: "text-warn" };
/** The meter spans 4 CR steps either side of the CR you wrote. */
const SPAN = 4;

/** Homebrew balance step: a Weak / Fair / Strong meter, a one-line tip and the 3 closest official monsters. */
export function BalanceCheck({ monster }: { monster: MonsterData }) {
  const b = checkBalance(monster);
  if (!b.stats.hp || !b.stats.dpr)
    return <p className="text-sm text-muted">Fill in Hit Points and at least one attack with damage, like “Hit: 8 (1d10 + 3) Piercing damage”, and the check shows here.</p>;
  return (
    <div className="flex flex-col gap-4">
      <Meter b={b} />
      <p className="text-sm">
        <span className="font-semibold">Tip: </span>
        {b.tip}
      </p>
      <Compare b={b} name={monster.name || "Yours"} />
      <p className="text-xs text-muted">
        Measured against the 341 monsters in the SRD 5.2.1. Spells it can cast aren&apos;t counted, so casters may read low.
      </p>
    </div>
  );
}

function Meter({ b }: { b: Balance }) {
  const pos = Math.min(1, Math.max(0, (b.gap + SPAN) / (SPAN * 2)));
  const fairFrom = ((SPAN - FAIR_STEPS) / (SPAN * 2)) * 100;
  const fairTo = ((SPAN + FAIR_STEPS) / (SPAN * 2)) * 100;
  const headline = b.verdict ? `${WORD[b.verdict]} for CR ${formatCr(b.stated)}` : `Fits CR ${formatCr(b.estimate)}`;
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <p aria-live="polite" className={`text-xl font-semibold ${b.verdict ? TONE[b.verdict] : ""}`}>
          {headline}
        </p>
        <p className="text-sm text-muted tabular-nums">
          Numbers fit CR {formatCr(b.estimate)} · defense {formatCr(b.defense)} · offense {formatCr(b.offense)}
        </p>
      </div>
      {b.verdict && (
        <div aria-hidden="true" className="flex flex-col gap-1">
          <div className="relative h-3 rounded-full bg-surface-2">
            <div className="absolute inset-y-0 rounded-full bg-good/25" style={{ left: `${fairFrom}%`, right: `${100 - fairTo}%` }} />
            <div className="absolute top-1/2 size-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-surface bg-text" style={{ left: `${pos * 100}%` }} />
          </div>
          <div className="grid grid-cols-3 text-xs text-muted">
            <span>Weak</span>
            <span className="text-center">Fair</span>
            <span className="text-right">Strong</span>
          </div>
        </div>
      )}
    </div>
  );
}

const ROWS: { label: string; get: (s: MonsterStats & { cr?: number | null }) => string }[] = [
  { label: "CR", get: (s) => formatCr(s.cr) },
  { label: "Armor Class", get: (s) => String(s.ac) },
  { label: "Hit Points", get: (s) => String(s.hp) },
  { label: "Damage / round", get: (s) => String(Math.round(s.dpr)) },
  { label: "To hit", get: (s) => (s.attack === null ? "–" : signed(s.attack)) },
  { label: "Save DC", get: (s) => (s.dc === null ? "–" : String(s.dc)) },
];

/** Yours beside the 3 closest official monsters. */
function Compare({ b, name }: { b: Balance; name: string }) {
  const cols = [{ key: "yours", name, href: null as string | null, s: { ...b.stats, cr: b.stated } }, ...b.closest.map((c) => ({ key: c.id, name: c.name, href: `/library?q=${encodeURIComponent(c.name)}`, s: c }))];
  return (
    <div className="flex flex-col gap-1">
      <h3 className="eyebrow">Closest official monsters</h3>
      <div className="overflow-hidden rounded-md border border-border">
        <table className="w-full table-fixed text-xs tabular-nums sm:text-sm">
          <thead>
            <tr className="border-b border-border bg-surface-2">
              <th scope="col" className="w-[4.5rem] px-1.5 py-2 text-left font-medium text-muted sm:w-32 sm:px-2">
                <span className="sr-only">Number</span>
              </th>
              {cols.map((c, i) => (
                <th key={c.key} scope="col" className={`break-words px-1.5 py-2 text-left align-bottom font-semibold leading-tight sm:px-2 ${i === 0 ? "text-accent" : ""}`}>
                  {c.href ? (
                    <Link href={c.href} className="hover:underline">
                      {c.name}
                    </Link>
                  ) : (
                    c.name
                  )}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {ROWS.map((r) => (
              <tr key={r.label} className="border-b border-border last:border-0">
                <th scope="row" className="px-1.5 py-1.5 text-left font-normal leading-tight text-muted sm:px-2">
                  {r.label}
                </th>
                {cols.map((c, i) => (
                  <td key={c.key} className={`px-1.5 py-1.5 sm:px-2 ${i === 0 ? "font-semibold" : ""}`}>
                    {r.get(c.s)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
