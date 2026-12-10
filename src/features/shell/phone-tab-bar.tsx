"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { CalmToggle } from "./calm-toggle";
import { GROUP_LABELS, PHONE_MAIN, type AreaKey, type NavItem } from "./nav";
import { NavIcon } from "./nav-icons";
import { useCloseWhenHidden } from "@/lib/close-when-hidden";
import { OPEN_FEEDBACK } from "@/features/feedback/feedback-button";

/**
 * Phone area nav: a bottom bar with Home, Prep, Run and Wiki plus More, which opens a
 * sheet with the rest (After, Story, World, Tools), grouped like the laptop rail. Laptops keep the left rail (this bar is sm:hidden).
 */
export function PhoneTabBar({ items, area, worldHref, worldName, feedback = false }: { items: NavItem[]; area?: AreaKey; worldHref: string; worldName: string; /** Show "Send feedback" (the header hides it on phones). */ feedback?: boolean }) {
  const sheet = useRef<HTMLDialogElement>(null);
  useCloseWhenHidden(sheet);
  const pathname = usePathname();
  // A tap in the sheet moves to another page; close the sheet when it does.
  useEffect(() => sheet.current?.close(), [pathname]);
  const main = PHONE_MAIN.map((k) => items.find((i) => i.key === k)).filter((i): i is NavItem => !!i?.href);
  const rest = items.filter((i) => i.href && !PHONE_MAIN.includes(i.key));
  const moreOn = !!area && !PHONE_MAIN.includes(area);
  const cell = (on: boolean) =>
    `flex min-h-12 flex-1 flex-col items-center justify-center gap-0.5 rounded-md px-1 text-xs font-medium ${on ? "bg-accent-soft font-semibold text-text" : "text-muted hover:bg-surface-2 hover:text-text"}`;
  return (
    <>
      <nav
        aria-label="Areas"
        className="fixed inset-x-0 bottom-0 z-10 flex gap-1 border-t border-border bg-surface px-2 pt-1 pb-[max(0.25rem,env(safe-area-inset-bottom))] print:hidden sm:hidden [html[data-framed]_&]:hidden"
      >
        {main.map((i) => (
          <Link key={i.key} href={i.href!} aria-current={i.key === area ? "page" : undefined} className={cell(i.key === area)}>
            <NavIcon area={i.key} className={`size-5 ${i.key === area ? "text-accent" : ""}`} />
            {i.label}
          </Link>
        ))}
        <button type="button" aria-haspopup="dialog" aria-current={moreOn ? "page" : undefined} onClick={() => sheet.current?.showModal()} className={cell(moreOn)}>
          <svg aria-hidden="true" viewBox="0 0 24 24" className={`size-5 ${moreOn ? "text-accent" : ""}`} fill="currentColor"><circle cx="5.5" cy="12" r="1.6" /><circle cx="12" cy="12" r="1.6" /><circle cx="18.5" cy="12" r="1.6" /></svg>
          More
        </button>
      </nav>
      <dialog
        ref={sheet}
        aria-label="More areas"
        onClick={(e) => e.target === sheet.current && sheet.current?.close()}
        className="m-0 mt-auto w-full max-w-none rounded-t-2xl border border-border bg-surface p-0 text-text backdrop:bg-black/40 sm:hidden"
      >
        <div className="flex items-center justify-between border-b border-border px-4 py-3">
          <h2 className="text-base font-semibold">More</h2>
          <button type="button" onClick={() => sheet.current?.close()} className="min-h-11 rounded-md px-3 text-sm text-muted hover:bg-surface-2 hover:text-text">
            Close
          </button>
        </div>
        <div className="flex flex-col gap-1 p-2 pb-[max(0.5rem,env(safe-area-inset-bottom))]">
          {(["campaign", "world", "tools"] as const).filter((g) => rest.some((i) => i.group === g)).map((g) => (
            <section key={g}>
              <h3 className="eyebrow px-3 pt-1 pb-0.5">{GROUP_LABELS[g]}</h3>
              <ul className="grid grid-cols-2 gap-1">
                {rest.filter((i) => i.group === g).map((i) => (
                  <li key={i.key}>
                    <Link href={i.href!} aria-current={i.key === area ? "page" : undefined} className={`flex min-h-12 items-center gap-2.5 rounded-md px-3 text-sm ${i.key === area ? "bg-accent-soft font-semibold" : "hover:bg-surface-2"}`}>
                      <NavIcon area={i.key} />
                      {i.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ))}
          <div className="border-t border-border pt-1">
            <CalmToggle withLabel className="min-h-12 w-full px-3" />
          </div>
          {feedback && (
            <button type="button" onClick={() => { sheet.current?.close(); window.dispatchEvent(new Event(OPEN_FEEDBACK)); }} className="flex min-h-12 items-center rounded-md px-3 text-left text-sm hover:bg-surface-2">
              Send feedback
            </button>
          )}
          <Link href={worldHref} className="flex min-h-12 items-center rounded-md px-3 text-sm hover:bg-surface-2">
            World overview: {worldName}
          </Link>
        </div>
      </dialog>
    </>
  );
}
