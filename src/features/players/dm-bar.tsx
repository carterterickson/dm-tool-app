import Link from "next/link";

const pill = "inline-flex min-h-9 shrink-0 items-center rounded-md px-3 text-sm font-semibold";

/**
 * The DM looking at their own players' portal (not a preview): one bar on every player page with a
 * way back to the DM app (Carter, Dec 7: "no way to get back to my DM view" once off the wiki page).
 */
export function DmBar({ href, viewAs }: { href: string; viewAs?: string }) {
  return (
    <div role="status" className="border-b border-dm-only-line bg-dm-only-soft text-dm-only" data-testid="dm-bar">
      <div className="mx-auto flex w-full max-w-7xl flex-wrap items-center gap-x-3 gap-y-1 px-4 py-1.5 lg:px-8">
        <p className="min-w-0 flex-1 truncate text-sm sm:whitespace-normal">
          <span className="max-sm:hidden">You&apos;re the DM, looking at the players&apos; portal</span>
          <span className="sm:hidden">Players&apos; portal</span>
        </p>
        {viewAs && (
          <Link href={viewAs} className={`${pill} border border-dm-only-line hover:bg-dm-only-line/40 max-sm:hidden`}>
            Preview as a player
          </Link>
        )}
        <Link href={href} className={`${pill} bg-dm-only text-surface hover:opacity-90`}>
          Back to DM view
        </Link>
      </div>
    </div>
  );
}
