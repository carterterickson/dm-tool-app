import type { ReactNode } from "react";

/**
 * Library layout on laptops: the page fills the window under the top bar and never scrolls
 * itself. The left panel keeps search and filters in place and scrolls only the results;
 * the entry on the right scrolls on its own. Phones scroll the page as usual.
 */
export const libraryMain =
  "mx-auto flex w-full max-w-[96rem] flex-col gap-4 px-4 py-6 lg:h-[calc(100dvh-4.0625rem)] lg:overflow-hidden lg:px-8";
export const libraryGrid =
  "grid gap-5 lg:min-h-0 lg:flex-1 lg:grid-cols-[24rem_minmax(0,1fr)] xl:grid-cols-[26rem_minmax(0,1fr)]";
export const libraryDetail =
  "scroll-thin min-w-0 flex-col gap-3 lg:min-h-0 lg:overflow-y-auto lg:overscroll-contain lg:pr-2";

export function LibraryPanel({ hidden = false, children }: { hidden?: boolean; children: ReactNode }) {
  return (
    <div
      className={`${hidden ? "hidden lg:flex" : "flex"} min-w-0 flex-col lg:min-h-0 lg:overflow-hidden lg:rounded-xl lg:border lg:border-border lg:bg-surface-2 lg:p-4`}
    >
      {children}
    </div>
  );
}
