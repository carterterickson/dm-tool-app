"use client";

import { useState, useTransition } from "react";
import { button, buttonQuiet, input } from "@/components/ui/styles";
import { createStub } from "@/features/lore/actions";
import { formatPrice, parsePrice, parseTable, rollTable, tableDie, type Coin, type TableRoll } from "./economy";

/** Quick converter for the world's coins (T-02.09.01). */
export function CurrencyConverter({ coins }: { coins: Coin[] }) {
  const [text, setText] = useState(`1 ${coins.at(-1)?.abbr ?? "gp"}`);
  const value = parsePrice(text, coins);
  return (
    <div className="flex flex-col gap-2 rounded-lg border border-border bg-surface p-4">
      <label className="flex flex-col gap-1 text-sm font-medium">
        Convert
        <input className={input} value={text} onChange={(e) => setText(e.target.value)} placeholder="e.g. 3 gp 4 sp" />
      </label>
      {value === null ? (
        <p className="text-sm text-muted">Type an amount with a coin: {coins.map((c) => c.abbr).join(", ")}</p>
      ) : (
        <ul className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
          {coins.map((c) => (
            <li key={c.abbr}>
              <span className="font-mono">{Number((value / c.worth).toFixed(2)).toLocaleString("en-US")}</span> {c.abbr}
            </li>
          ))}
          <li className="text-muted">≈ {formatPrice(value, coins)}</li>
        </ul>
      )}
    </div>
  );
}

type Pc = { id: string; name: string };

/** Roll a treasure table, then log the result to the campaign's loot (T-02.09.03, T-02.09.04). */
export function TreasureRoller({
  worldId,
  table,
  campaignId,
  pcs,
  sessionNumber,
  preview = false,
}: {
  worldId: string;
  table: { id: string; name: string; fields: Record<string, string> };
  campaignId?: string;
  pcs: Pc[];
  sessionNumber?: number;
  preview?: boolean;
}) {
  const [result, setResult] = useState<TableRoll | null>(null);
  const [who, setWho] = useState("");
  const [logged, setLogged] = useState(false);
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const rows = parseTable(table.fields.rows);

  const doRoll = () => {
    setLogged(false);
    setError("");
    setResult(rollTable(rows, table.fields.die, Math.random));
  };

  const log = () => {
    if (!result || !campaignId) return;
    if (preview) {
      setLogged(true);
      return;
    }
    start(async () => {
      try {
        const plain = result.result.replace(/@\[([^\]\n]{1,200})\]\([0-9a-f-]{36}\)/g, "$1");
        const value = /\d\s*[a-z]{1,6}\b/i.test(plain) ? plain.match(/[\d,]+\s*[a-z]{1,6}\b/i)?.[0] ?? "" : "";
        const item = result.result.match(/@\[[^\]\n]{1,200}\]\(([0-9a-f-]{36})\)/)?.[1];
        await createStub({
          worldId,
          campaignId,
          type: "loot",
          name: plain.slice(0, 200),
          summary: `Rolled on ${table.name}`,
          fields: { who, value, session: sessionNumber ? String(sessionNumber) : "", item: item ?? "" },
        });
        setLogged(true);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Couldn't log it");
      }
    });
  };

  return (
    <div className="flex flex-col gap-2">
      <button type="button" className={`${buttonQuiet} min-h-9 self-start px-3`} onClick={doRoll} disabled={!rows.length}>
        {rows.length ? `Roll ${tableDie(rows, table.fields.die)}` : "No rows yet"}
      </button>
      {result && (
        <div aria-live="polite" className="flex flex-col gap-2 rounded-md bg-accent-soft p-3">
          <p>
            <span className="font-mono text-sm text-muted">
              {result.die} → {result.total}
            </span>
            <br />
            <span className="font-medium">{result.result.replace(/@\[([^\]\n]{1,200})\]\([0-9a-f-]{36}\)/g, "$1")}</span>
          </p>
          {campaignId ? (
            logged ? (
              <p className="text-sm text-good">Logged to the loot log.</p>
            ) : (
              <div className="flex flex-wrap items-center gap-2">
                <label className="sr-only" htmlFor={`who-${table.id}`}>
                  Who took it
                </label>
                <select id={`who-${table.id}`} className={`${input} min-h-9 w-auto`} value={who} onChange={(e) => setWho(e.target.value)}>
                  <option value="">Party (shared)</option>
                  {pcs.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
                <button type="button" className={`${button} min-h-9 px-3`} disabled={pending} onClick={log}>
                  Add to loot log
                </button>
              </div>
            )
          ) : (
            <p className="text-sm text-muted">Pick a campaign to log loot.</p>
          )}
          {error && <p role="alert" className="text-sm text-bad">{error}</p>}
        </div>
      )}
    </div>
  );
}
