import Link from "next/link";
import type { ReactNode } from "react";
import { buttonQuiet } from "@/components/ui/styles";
import { FilterSelect } from "@/components/ui/filter-select";
import { TypeBadge } from "@/features/lore/mention-textarea";
import { typeDef } from "@/features/lore/registry";
import { EmptyState, splitEmptyText, type EmptyIcon } from "@/components/ui/empty-state";

export type WbRow = { id: string; name: string; type: string; summary: string; status: string; tags: string[]; fields: Record<string, string>; campaign_id?: string | null; aliases?: string[] };

export const TABS = [
  { key: "", label: "Overview" },
  { key: "peoples", label: "Peoples" },
  { key: "pantheon", label: "Pantheon" },
  { key: "rules", label: "World rules" },
  { key: "economy", label: "Economy" },
  { key: "tables", label: "Random tables" },
  { key: "travel", label: "Travel and downtime" },
  { key: "cosmos", label: "Cosmos" },
  { key: "calendar", label: "Calendar" },
  { key: "timeline", label: "Timeline" },
  { key: "health", label: "World health" },
  { key: "sound", label: "Sound" },
  { key: "systems", label: "Game system" },
] as const;

export type TabKey = (typeof TABS)[number]["key"];

/**
 * Sub-navigation for the worldbuilding pages, on one line at every width (Carter, Dec 5: tabs that
 * wrap or scroll sideways are out). The overview's cards are the menu there, so it shows nothing;
 * an area page gets "All areas" plus a dropdown to jump to any other area.
 */
export function WbTabs({ base, current }: { base: string; current: TabKey }) {
  if (!current) return null;
  return (
    <nav aria-label="Worldbuilding" className="flex items-center gap-3 border-b border-border pb-3">
      <Link href={base} className="inline-flex min-h-11 items-center text-sm text-muted hover:text-text hover:underline sm:min-h-9">
        ← All areas
      </Link>
      <FilterSelect
        label="Area"
        hideLabel
        value={current}
        groups={[{ options: TABS.filter((t) => t.key).map((t) => ({ value: t.key, label: t.label, href: `${base}/${t.key}` })) }]}
        className="w-56"
      />
    </nav>
  );
}

/** Sections that are a tab of Workshop or Settings: the shell's title block names them (first-time review, choice 4 A). */
const HEADED: TabKey[] = ["", "rules", "calendar", "timeline", "tables", "systems"];

export function WbPage({ base, current, title, intro, children }: { base: string; current: TabKey; title: string; intro?: string; children: ReactNode }) {
  return (
    <main className="flex w-full max-w-5xl flex-col gap-5 px-4 sm:px-8 py-6">
      {!HEADED.includes(current) && (
        <div className="flex flex-col gap-1">
          <p className="eyebrow">Worldbuilding</p>
          <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
          {intro && <p className="max-w-2xl text-muted">{intro}</p>}
        </div>
      )}
      <WbTabs base={base} current={current} />
      {children}
    </main>
  );
}

export function SectionHead({ title, worldId, type, campaignId, count }: { title: string; worldId: string; type: string; campaignId?: string; count?: number }) {
  const q = new URLSearchParams({ type });
  if (campaignId) q.set("campaign", campaignId);
  return (
    <div className="flex items-center justify-between gap-3">
      <h2 className="eyebrow">
        {title}
        {count !== undefined && <span className="ml-1 font-normal">({count})</span>}
      </h2>
      <Link href={`/w/${worldId}/lore/new?${q}`} className={`${buttonQuiet} min-h-9 px-3`}>
        New {typeDef(type).label.toLowerCase()}
      </Link>
    </div>
  );
}

export function Empty({ children, icon = "world" }: { children: ReactNode; icon?: EmptyIcon }) {
  const parts: { title: ReactNode; hint?: string } = typeof children === "string" ? splitEmptyText(children) : { title: children };
  return <EmptyState compact icon={icon} title={parts.title} hint={parts.hint} />;
}

export function EntityName({ worldId, row, className = "" }: { worldId: string; row: Pick<WbRow, "id" | "name" | "type">; className?: string }) {
  return (
    <Link href={`/w/${worldId}/lore/${row.id}`} className={`inline-flex items-center gap-1.5 font-medium hover:underline ${className}`}>
      <TypeBadge type={row.type} />
      {row.name}
    </Link>
  );
}

export function Chip({ children, tone = "plain" }: { children: ReactNode; tone?: "plain" | "ally" | "rival" | "accent" }) {
  const cls =
    tone === "ally"
      ? "border-good/40 text-good"
      : tone === "rival"
        ? "border-bad/40 text-bad"
        : tone === "accent"
          ? "border-accent/40 bg-accent-soft text-text"
          : "border-border text-muted";
  return <span className={`inline-flex items-center rounded-full border px-2 py-0.5 text-xs ${cls}`}>{children}</span>;
}

/** Strips @[Name](id) to Name for compact display. */
export function plainMentions(text: string | undefined) {
  return (text ?? "").replace(/@\[([^\]\n]{1,200})\]\([0-9a-f-]{36}\)/g, "$1");
}
