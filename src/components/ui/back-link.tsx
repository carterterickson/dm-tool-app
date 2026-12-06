"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { createContext, useContext, useLayoutEffect } from "react";

/**
 * "↑ Lore": one step up the path, like a file explorer's Up arrow, so a drill-down page never
 * strands you (Carter, Dec 2). "← Back" is the other kind: the screen you were just on
 * (Carter, Dec 3). Inside the app shell both sit side by side at the top left (note #201,
 * Dec 4: "the Back and Up buttons need to be by each other"), so a page's own Up link hands
 * itself to the shell instead of drawing above the title. Elsewhere it draws in place.
 */
export type PageUp = { pathname: string; href: string; label: string };
const UpSlot = createContext<((u: PageUp | null) => void) | null>(null);
export const UpSlotProvider = UpSlot.Provider;

export function BackLink({ href, label, className = "" }: { href: string; label: string; className?: string }) {
  const slot = useContext(UpSlot);
  const pathname = usePathname();
  useLayoutEffect(() => {
    if (!slot) return;
    slot({ pathname, href, label });
    return () => slot(null);
  }, [slot, pathname, href, label]);
  if (slot) return null;
  return <UpLink href={href} label={label} className={className} />;
}

/** The Up link itself. */
export function UpLink({ href, label, className = "" }: { href: string; label: string; className?: string }) {
  return (
    <Link
      href={href}
      data-up-link=""
      title={`Up to ${label}`}
      className={`inline-flex min-h-9 items-center gap-1.5 self-start rounded-md pr-2 text-sm font-medium text-muted hover:text-text print:hidden ${className}`}
    >
      <span aria-hidden="true">↑</span>
      <span>
        <span className="sr-only">Up to </span>
        {label}
      </span>
    </Link>
  );
}
