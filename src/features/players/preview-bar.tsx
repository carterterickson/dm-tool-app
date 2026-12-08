"use client";

import { Popover } from "@/components/ui/popover";
import type { PreviewInfo } from "./data";

const pill = "inline-flex min-h-9 items-center rounded-md px-3 text-sm font-semibold";

/**
 * The DM's "previewing as a player" bar (Carter's pick A, Dec 7). Sits in the sticky header on every
 * player page while the preview lasts. Plain links: the preview route sets or clears the cookie.
 */
export function PreviewBar({ campaignId, preview }: { campaignId: string; preview: PreviewInfo }) {
  const go = (q: string) => `/play/${campaignId}/preview?${q}`;
  const current = preview.pcId ? `pc:${preview.pcId}` : preview.userId;
  const others = preview.people.filter((p) => p.userId !== current);
  return (
    <div role="status" className="border-b border-dm-only-line bg-dm-only-soft text-dm-only">
      <div className="mx-auto flex w-full max-w-7xl flex-wrap items-center gap-x-3 gap-y-1 px-4 py-1.5 lg:px-8">
        <p className="min-w-0 flex-1 truncate text-sm sm:whitespace-normal">
          <span className="max-sm:hidden">Previewing as </span>
          <span className="sm:hidden">Preview: </span>
          <b className="font-semibold">{preview.label}</b>
          <span className="max-sm:sr-only"> · read-only, nothing you type is saved</span>
        </p>
        {others.length > 0 && (
          <Popover
            label="Switch player"
            align="end"
            triggerClassName={`${pill} border border-dm-only-line hover:bg-dm-only-line/40`}
            trigger={
              <>
                Switch<span className="max-sm:sr-only">&nbsp;player</span>&nbsp;<span aria-hidden>▾</span>
              </>
            }
          >
            {() => (
              <ul className="flex w-64 flex-col">
                {others.map((p) => (
                  <li key={p.userId}>
                    <a href={go(`as=${encodeURIComponent(p.userId)}`)} className="flex min-h-11 items-center rounded-md px-3 hover:bg-surface-2">
                      {p.label}
                    </a>
                  </li>
                ))}
              </ul>
            )}
          </Popover>
        )}
        <a href={go("exit=1")} className={`${pill} bg-dm-only text-surface hover:opacity-90`}>
          Exit<span className="max-sm:sr-only">&nbsp;preview</span>
        </a>
      </div>
    </div>
  );
}
