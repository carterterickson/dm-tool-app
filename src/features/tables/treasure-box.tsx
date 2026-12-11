"use client";

// Review #548: the options that shape a treasure find, picked before drawing.
import { useId } from "react";
import { button, buttonQuiet, select } from "@/components/ui/styles";
import { TREASURE_SOURCES } from "./builtins";
import { TREASURE_KINDS, TREASURE_SIZES, TREASURE_THEMES, TREASURE_TIERS, type TreasureKind, type TreasureLine, type TreasureOptions } from "./treasure";

type Props = {
  options: TreasureOptions;
  onChange: (o: TreasureOptions) => void;
  onDraw: (o: TreasureOptions) => void;
  onClose?: () => void;
  /** The Run page's narrow side column. */
  compact?: boolean;
};

/** Carter's pick (Dec 11): every option as a labelled dropdown, kinds as checkboxes, then Draw. */
export function TreasureBox(p: Props) {
  return <FormLook {...p} />;
}

function Fields({ options: o, onChange, compact }: Pick<Props, "options" | "onChange" | "compact">) {
  const id = useId();
  const set = (patch: Partial<TreasureOptions>) => onChange({ ...o, ...patch });
  return (
    <div className={`grid gap-3 ${compact ? "" : "sm:grid-cols-2"}`}>
      <label className="flex flex-col gap-1 text-sm font-medium" htmlFor={`${id}-src`}>
        Found on or in
        <select id={`${id}-src`} className={select} value={o.source} onChange={(e) => set({ source: e.target.value })}>
          <option value="">Anywhere</option>
          {TREASURE_SOURCES.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
      </label>
      <label className="flex flex-col gap-1 text-sm font-medium" htmlFor={`${id}-size`}>
        How much
        <select id={`${id}-size`} className={select} value={o.size} onChange={(e) => set({ size: e.target.value as TreasureOptions["size"] })}>
          {TREASURE_SIZES.map((s) => (
            <option key={s.value} value={s.value}>
              {s.label}: {s.hint.toLowerCase()}
            </option>
          ))}
        </select>
      </label>
      <label className="flex flex-col gap-1 text-sm font-medium" htmlFor={`${id}-tier`}>
        How tough the foe or place
        <select id={`${id}-tier`} className={select} value={o.tier} onChange={(e) => set({ tier: e.target.value as TreasureOptions["tier"] })}>
          {TREASURE_TIERS.map((s) => (
            <option key={s.value} value={s.value}>
              {s.label}
            </option>
          ))}
        </select>
      </label>
      <label className="flex flex-col gap-1 text-sm font-medium" htmlFor={`${id}-theme`}>
        Magic items lean toward
        <select id={`${id}-theme`} className={select} value={o.theme} onChange={(e) => set({ theme: e.target.value as TreasureOptions["theme"] })}>
          {TREASURE_THEMES.map((s) => (
            <option key={s.value} value={s.value}>
              {s.label}
              {s.value === "any" ? "" : `: ${s.hint.toLowerCase()}`}
            </option>
          ))}
        </select>
      </label>
      <Kinds options={o} onChange={onChange} wide={!compact} />
    </div>
  );
}

function Kinds({ options: o, onChange, wide }: { options: TreasureOptions; onChange: (o: TreasureOptions) => void; wide?: boolean }) {
  const toggle = (k: TreasureKind) => onChange({ ...o, include: { ...o.include, [k]: !o.include[k] } });
  return (
    <fieldset className={`flex flex-col gap-1 ${wide ? "sm:col-span-2" : ""}`}>
      <legend className="mb-1 text-sm font-medium">What can be in it</legend>
      <div className="flex flex-wrap gap-x-4 gap-y-1">
        {TREASURE_KINDS.map((k) => (
          <label key={k.value} className="flex min-h-11 items-center gap-2 text-sm sm:min-h-9">
            <input type="checkbox" className="size-4 accent-[var(--color-accent)]" checked={o.include[k.value]} onChange={() => toggle(k.value)} />
            {k.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function Actions({ options, onDraw, onClose }: Pick<Props, "options" | "onDraw" | "onClose">) {
  const none = !Object.values(options.include).some(Boolean);
  return (
    <div className="flex flex-wrap items-center gap-2">
      <button type="button" className={button} disabled={none} onClick={() => onDraw(options)}>
        Draw treasure
      </button>
      {onClose && (
        <button type="button" className={buttonQuiet} onClick={onClose}>
          Cancel
        </button>
      )}
      {none && <span className="text-sm text-muted">Tick at least one kind.</span>}
    </div>
  );
}

function FormLook(p: Props) {
  return (
    <section aria-label="Treasure options" data-testid="treasure-box" className="flex flex-col gap-4 rounded-lg border border-border bg-surface p-4">
      {!p.compact && (
        <div className="flex flex-col gap-0.5">
          <h2 className="text-base font-semibold">Treasure options</h2>
          <p className="text-sm text-muted">Set what fits the fight or the place, then draw. Your choices stay for next time.</p>
        </div>
      )}
      <Fields options={p.options} onChange={p.onChange} compact={p.compact} />
      <Actions {...p} />
    </section>
  );
}

const KIND_LABEL: Record<TreasureLine["kind"], string> = { coins: "Coins", gems: "Gems", art: "Art", magic: "Magic item", trinkets: "Also" };

/** One treasure find as a list, with its value in coins, gems and art. */
export function TreasureResultView({ label, lines, valueGp, compact }: { label: string; lines: TreasureLine[]; valueGp: number; compact?: boolean }) {
  return (
    <div className="flex flex-col gap-2" data-testid="treasure-result">
      <p className="text-sm text-muted">{label.replace(/^Treasure · /, "")}</p>
      <ul className={`flex flex-col gap-1.5 ${compact ? "text-sm" : "text-base"}`} data-testid="roll-result">
        {lines.map((l, i) => (
          <li key={i} className="flex gap-2">
            <span className={`shrink-0 font-semibold ${compact ? "w-20" : "w-24"} ${l.kind === "magic" ? "text-accent" : "text-muted"}`}>{KIND_LABEL[l.kind]}</span>
            <span className={l.kind === "magic" ? "font-medium" : ""}>{l.text}</span>
          </li>
        ))}
      </ul>
      {valueGp > 0 && <p className="text-sm text-muted">About {valueGp.toLocaleString("en-US")} gp in coins, gems and art.</p>}
    </div>
  );
}

