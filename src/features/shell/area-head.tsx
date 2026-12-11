"use client";

import Link from "next/link";
import { FilterSelect } from "@/components/ui/filter-select";
import type { SubItem } from "./nav";

/**
 * The title block for areas with several pages (first-time review, choices 3, 4 and 6 A):
 * the big title is the menu word you clicked, one plain line says what this page is for,
 * and the area's pages sit under it as tabs. Tabs never wrap or scroll: with more than
 * three, narrow windows get a dropdown instead (UI rule, Dec 3).
 */
export function AreaHead({ label, subs, current }: { label: string; subs: SubItem[]; current: string }) {
  const here = subs.find((s) => s.href === current);
  const many = subs.length > 3;
  return (
    <div data-area-head className="flex w-full max-w-7xl flex-col gap-3 px-4 pt-6 sm:px-8 print:hidden [html[data-framed]_&]:hidden">
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">{label}</h1>
        {here?.hint && <p className="max-w-prose text-sm text-pretty text-muted">{here.hint}</p>}
      </div>
      <nav aria-label={`${label} pages`} className={`gap-1 border-b border-border ${many ? "hidden lg:flex" : "flex"}`}>
        {subs.map((s) => (
          <Link
            key={s.href}
            href={s.href}
            aria-current={s.href === current ? "page" : undefined}
            className={`-mb-px shrink-0 border-b-2 px-3 py-2 text-sm whitespace-nowrap ${s.href === current ? "border-accent font-semibold text-text" : "border-transparent text-muted hover:text-text"}`}
          >
            {s.label}
          </Link>
        ))}
      </nav>
      {many && (
        <FilterSelect
          label={`${label} pages`}
          hideLabel
          value={current}
          groups={[{ options: subs.map((s) => ({ value: s.href, label: s.label, href: s.href })) }]}
          className="w-full sm:w-72 lg:hidden"
        />
      )}
    </div>
  );
}
