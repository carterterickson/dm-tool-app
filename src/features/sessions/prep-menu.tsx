"use client";

import Link from "next/link";
import { useRef, type ReactNode } from "react";
import { useCloseWhenHidden } from "@/lib/close-when-hidden";

const item = "flex min-h-10 w-full items-center rounded-md px-3 text-left text-sm hover:bg-surface-2";
const dialogCls = "m-auto w-[min(36rem,calc(100vw-2rem))] rounded-xl border border-border bg-surface p-0 text-text shadow-2xl backdrop:bg-black/40";

/**
 * The prep page's ⋯ menu (Carter, Dec 7: the header had too much going on). Session details, the
 * prep reminder, print, and the session's other pages live here instead of on the page.
 */
export function PrepMenu({ details, reminder, links }: { details: ReactNode; reminder?: ReactNode; links: { label: string; href: string }[] }) {
  const menu = useRef<HTMLDetailsElement>(null);
  const detailsDlg = useRef<HTMLDialogElement>(null);
  useCloseWhenHidden(detailsDlg);
  const reminderDlg = useRef<HTMLDialogElement>(null);
  useCloseWhenHidden(reminderDlg);
  const close = () => menu.current?.removeAttribute("open");
  return (
    <>
      <details ref={menu} className="relative print:hidden">
        <summary aria-label="More" title="More: session details, reminder, print" className="grid size-9 cursor-pointer list-none place-items-center rounded-md border border-border bg-surface text-lg font-bold leading-none hover:bg-surface-2">
          ⋯
        </summary>
        <div role="menu" className="absolute right-0 top-full z-30 mt-1 flex w-56 flex-col rounded-lg border border-border bg-surface p-1 shadow-lg">
          <button type="button" role="menuitem" className={item} onClick={() => (close(), detailsDlg.current?.showModal())}>
            Session details
          </button>
          {reminder && (
            <button type="button" role="menuitem" className={item} onClick={() => (close(), reminderDlg.current?.showModal())}>
              Remind me / add to calendar
            </button>
          )}
          <button type="button" role="menuitem" className={item} onClick={() => (close(), window.print())}>
            Print prep
          </button>
          <div className="my-1 border-t border-border" />
          {links.map((l) => (
            <Link key={l.href} href={l.href} role="menuitem" className={item}>
              {l.label}
            </Link>
          ))}
        </div>
      </details>
      <dialog ref={detailsDlg} aria-label="Session details" className={dialogCls}>
        <div className="flex flex-col gap-3 p-5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-lg font-semibold">Session details</h2>
            <button type="button" onClick={() => detailsDlg.current?.close()} className="min-h-9 rounded-md border border-border px-3 text-sm">
              Close
            </button>
          </div>
          {details}
        </div>
      </dialog>
      {reminder && (
        <dialog ref={reminderDlg} aria-label="Prep reminder" className={dialogCls}>
          <div className="flex flex-col gap-3 p-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-lg font-semibold">Prep reminder</h2>
              <button type="button" onClick={() => reminderDlg.current?.close()} className="min-h-9 rounded-md border border-border px-3 text-sm">
                Close
              </button>
            </div>
            {reminder}
          </div>
        </dialog>
      )}
    </>
  );
}
