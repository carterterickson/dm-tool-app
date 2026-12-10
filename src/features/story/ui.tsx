import Link from "next/link";
import type { ReactNode } from "react";
import { buttonQuiet, input } from "@/components/ui/styles";
import { typeDef } from "@/features/lore/registry";
import { StatusSelect } from "@/features/sessions/status-select";
import { quickAdd } from "./actions";
import type { StoryRow } from "@/features/sessions/prep";
import { EmptyState, splitEmptyText, type EmptyIcon } from "@/components/ui/empty-state";

export type Ctx = { worldId: string; campaignId: string };
export const lore = (ctx: Ctx, id: string) => `/w/${ctx.worldId}/lore/${id}`;

const TABS = [
  { key: "story", label: "Threads and secrets", path: "story" },
  { key: "characters", label: "Character arcs", path: "story/characters" },
  { key: "arcs", label: "Story arcs", path: "story/arcs" },
  { key: "mysteries", label: "Mysteries", path: "story/mysteries" },
  { key: "world", label: "World turn", path: "world" },
  { key: "trackers", label: "Factions and clocks", path: "world/trackers" },
] as const;

/**
 * Sub-navigation for the Story area, on phones only. Laptops use the sidebar's Story pages,
 * which list the same six (note #294).
 */
export function StoryTabs({ ctx, active }: { ctx: Ctx; active: (typeof TABS)[number]["key"] }) {
  return (
    <nav aria-label="Story sections" className="-mx-1 flex gap-1 overflow-x-auto pb-1 [scrollbar-width:none] sm:hidden">
      {TABS.map((t) => (
        <Link
          key={t.key}
          href={`/w/${ctx.worldId}/c/${ctx.campaignId}/${t.path}`}
          aria-current={t.key === active ? "page" : undefined}
          className={`shrink-0 rounded-md px-3 py-2 text-sm ${t.key === active ? "bg-accent-soft font-medium text-text" : "text-muted hover:bg-surface-2"}`}
        >
          {t.label}
        </Link>
      ))}
    </nav>
  );
}

export function Section({ id, title, hint, dm, actions, children }: { id: string; title: string; hint?: string; dm?: boolean; actions?: ReactNode; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3" aria-labelledby={`${id}-h`}>
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 id={`${id}-h`} className={`text-lg font-semibold ${dm ? "text-dm-only" : ""}`}>
            {title}
          </h2>
          {hint && <p className="text-sm text-muted">{hint}</p>}
        </div>
        {actions}
      </div>
      {children}
    </section>
  );
}

export function Empty({ children, icon = "story" }: { children: ReactNode; icon?: EmptyIcon }) {
  const parts: { title: ReactNode; hint?: string } = typeof children === "string" ? splitEmptyText(children) : { title: children };
  return <EmptyState compact icon={icon} title={parts.title} hint={parts.hint} />;
}

/** One-line add form. Extra hidden template values go in `fields`. */
export function AddForm({ ctx, type, placeholder, fields = {}, small, children }: { ctx: Ctx; type: string; placeholder: string; fields?: Record<string, string>; small?: boolean; children?: ReactNode }) {
  const id = `add-${type}-${Object.values(fields).join("-")}`;
  return (
    <form action={quickAdd} className="flex flex-wrap gap-2 sm:flex-nowrap">
      <input type="hidden" name="worldId" value={ctx.worldId} />
      <input type="hidden" name="campaignId" value={ctx.campaignId} />
      <input type="hidden" name="type" value={type} />
      {Object.entries(fields).map(([k, v]) => (
        <input key={k} type="hidden" name={`f_${k}`} value={v} />
      ))}
      <label className="sr-only" htmlFor={id}>
        New {typeDef(type).label}
      </label>
      <input id={id} name="name" required maxLength={200} placeholder={placeholder} className={`${input} min-w-0 flex-1 ${small ? "min-h-9 sm:text-sm" : ""}`} />
      {children}
      <button className={`${buttonQuiet} shrink-0 ${small ? "min-h-9" : ""}`}>Add</button>
    </form>
  );
}

export function Status({ row }: { row: StoryRow }) {
  return <StatusSelect id={row.id} value={row.status} options={typeDef(row.type).statuses} label={`Status of ${row.name}`} />;
}

export function Badge({ tone = "muted", children }: { tone?: "muted" | "warn" | "good" | "bad" | "dm" | "accent"; children: ReactNode }) {
  const cls = {
    muted: "border-border text-muted",
    warn: "border-warn text-warn",
    good: "border-good text-good",
    bad: "border-bad text-bad",
    dm: "border-dm-only-line text-dm-only",
    accent: "border-accent text-accent",
  }[tone];
  return <span className={`inline-flex items-center rounded border px-1.5 py-0.5 text-xs font-medium ${cls}`}>{children}</span>;
}

export { ClockCard, ClockPie } from "./clock-card";

export function Bar({ value, max, label }: { value: number; max: number; label: string }) {
  const pct = max ? Math.round((value / max) * 100) : 0;
  return (
    <div className="h-2 w-full overflow-hidden rounded bg-surface-2" role="meter" aria-label={label} aria-valuenow={value} aria-valuemin={0} aria-valuemax={max}>
      <div className="h-full bg-accent" style={{ width: `${pct}%` }} />
    </div>
  );
}
