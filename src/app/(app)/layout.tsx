import type { ReactNode } from "react";
import { Suspense } from "react";
import { LiveShell } from "@/features/shell/live-shell";
import { defaultWorldId, listWorlds } from "@/features/worlds/data";
import { PageSkeleton } from "@/components/ui/page-skeleton";

/**
 * The app shell for every world page and the Library. Next.js keeps a layout mounted
 * when you move between its pages, so a tap in the nav only swaps the content beside it.
 * (The "(app)" folder groups routes without changing their URLs.)
 */
export default function AppLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<ShellPlaceholder />}>
      <Shell>{children}</Shell>
    </Suspense>
  );
}

async function Shell({ children }: { children: ReactNode }) {
  const [worlds, lastWorld] = await Promise.all([listWorlds(), defaultWorldId()]);
  return (
    <LiveShell worlds={worlds} defaultWorldId={lastWorld}>
      <Suspense fallback={<PageSkeleton />}>{children}</Suspense>
    </LiveShell>
  );
}

/** First visit only: the bar's outline while the world list loads. */
function ShellPlaceholder() {
  return (
    <div className="flex min-h-full flex-1 flex-col" aria-busy="true">
      <header className="sticky top-0 z-10 flex min-h-[3.25rem] items-center border-b border-border bg-surface px-3 py-2 text-sm font-semibold tracking-tight sm:px-4">
        DM Tool
      </header>
      <p className="px-4 py-8 text-muted">Loading…</p>
    </div>
  );
}
