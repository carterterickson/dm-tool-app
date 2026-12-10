"use client";

// The live parts of a 5e sheet (cards #493 and #496): HP, temp HP, uses, slots, hit dice, death
// saves, inspiration, conditions and quick notes change on screen and save to the character a
// moment later. Shared by the Character sheet and My turn. Also the short and long rest walk-through.
import { useMemo, useRef, useState } from "react";
import { button, buttonQuiet, input } from "@/components/ui/styles";
import { saveLive, type LiveSheet } from "../actions";
import { derive, type Derived } from "./derive";
import { longRest, shortRest, shortRestBack, slotRows, type Limited } from "./limited";
import type { Sheet5e } from "./types";

export type LiveProps = {
  campaignId?: string;
  entityId: string;
  sheet: Sheet5e;
  /** No full sheet saved yet: the first save stores this one whole. */
  firstSave?: boolean;
};

export const liveOf = (s: Sheet5e): LiveSheet => ({
  hp: s.hp,
  temp: s.temp,
  uses: s.uses,
  slotsUsed: s.slotsUsed,
  hitDiceUsed: s.hitDiceUsed,
  death: s.death,
  exhaustion: s.exhaustion,
  inspiration: s.inspiration,
  conditions: s.conditions,
  notes: s.notes,
  coins: s.coins,
});

/** The live sheet: HP, uses and slots change here and save to the character a moment later. */
export function useLive(live?: LiveProps) {
  const [sheet, setSheet] = useState<Sheet5e | null>(live?.sheet ?? null);
  const [status, setStatus] = useState("");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const d = useMemo(() => (sheet ? derive(sheet) : null), [sheet]);
  const update = (next: Sheet5e) => {
    setSheet(next);
    if (!live?.campaignId) {
      setStatus("Preview: not saved");
      return;
    }
    setStatus("Saving…");
    if (timer.current) clearTimeout(timer.current);
    const campaignId = live.campaignId;
    timer.current = setTimeout(async () => {
      try {
        const r = await saveLive(campaignId, live.entityId, liveOf(next), live.firstSave ? next : undefined);
        setStatus(r.ok ? "Saved" : `Not saved: ${r.error}`);
      } catch {
        setStatus("Not saved: check your connection");
      }
    }, 600);
  };
  return { sheet, d, update, status };
}


/** Short or long rest, step by step: hit dice and what they healed, then what comes back. */
export function RestPanel({ kind, sheet, d, limited, update, onDone }: { kind: "short" | "long"; sheet: Sheet5e; d: Derived; limited: Limited[]; update: (s: Sheet5e) => void; onDone: () => void }) {
  const [dice, setDice] = useState(0);
  const [healed, setHealed] = useState("");
  const shownRest = kind;
  const diceLeft = Math.max(0, sheet.level - sheet.hitDiceUsed);
  const back = shortRestBack(sheet, d);
  const longBack = [
    d.hp < d.hpMax && `HP back to full (${d.hp} → ${d.hpMax})`,
    sheet.hitDiceUsed > 0 && `All ${sheet.level} hit dice`,
    slotRows(sheet, d).some((r) => r.used) && "All spell slots",
    ...limited.filter((f) => f.used).map((f) => f.name),
    sheet.exhaustion > 0 && `One level of Exhaustion goes (${sheet.exhaustion} → ${sheet.exhaustion - 1})`,
    sheet.temp > 0 && "Temp HP fade",
  ].filter(Boolean) as string[];
  return shownRest === "short" ? (
            <div
              className="flex flex-col gap-2.5 rounded-md bg-surface-2 p-3 text-sm"
              role="group"
              aria-label="Short rest"
            >
              <p className="font-medium">
                Short rest: 1 hour of light activity.
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <span>1. Spend hit dice</span>
                <button
                  type="button"
                  className="grid size-8 place-items-center rounded-md border border-border bg-surface"
                  aria-label="One less hit die"
                  disabled={dice <= 0}
                  onClick={() => setDice(dice - 1)}
                >
                  −
                </button>
                <b className="w-5 text-center tabular-nums" aria-live="polite">
                  {dice}
                </b>
                <button
                  type="button"
                  className="grid size-8 place-items-center rounded-md border border-border bg-surface"
                  aria-label="One more hit die"
                  disabled={dice >= diceLeft}
                  onClick={() => setDice(dice + 1)}
                >
                  +
                </button>
                <span className="text-muted">of {diceLeft}</span>
              </div>
              {dice > 0 && (
                <label className="flex flex-wrap items-center gap-2">
                  <span>
                    2. Roll {dice}d{d.hitDie}{" "}
                    {d.mods.con
                      ? `${d.mods.con > 0 ? "+" : "−"} ${Math.abs(d.mods.con * dice)}`
                      : ""}{" "}
                    and type the total:
                  </span>
                  <input
                    inputMode="numeric"
                    className={`${input} w-20 text-center`}
                    value={healed}
                    onChange={(e) =>
                      setHealed(e.target.value.replace(/\D/g, "").slice(0, 3))
                    }
                    aria-label="HP healed"
                  />
                </label>
              )}
              <p>
                {dice > 0 ? "3." : "2."} Comes back:{" "}
                {back.length
                  ? back.join(", ")
                  : "nothing else on a short rest."}
              </p>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  className={buttonQuiet}
                  onClick={() => onDone()}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className={button}
                  onClick={() => {
                    update(
                      shortRest(sheet, d, {
                        dice,
                        healed: Number(healed) || 0,
                      }),
                    );
                    onDone();
                  }}
                >
                  Finish short rest
                </button>
              </div>
            </div>
          ) : (
            <div
              className="flex flex-col gap-2.5 rounded-md bg-surface-2 p-3 text-sm"
              role="group"
              aria-label="Long rest"
            >
              <p className="font-medium">
                Long rest: 8 hours, at least 6 of them asleep.
              </p>
              {longBack.length ? (
                <ul className="list-disc pl-5">
                  {longBack.map((x) => (
                    <li key={x}>{x}</li>
                  ))}
                </ul>
              ) : (
                <p className="text-muted">You&apos;re already fully rested.</p>
              )}
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  className={buttonQuiet}
                  onClick={() => onDone()}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className={button}
                  onClick={() => {
                    update(longRest(sheet, d));
                    onDone();
                  }}
                >
                  Finish long rest
                </button>
              </div>
            </div>
  );
}
