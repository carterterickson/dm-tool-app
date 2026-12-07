import Link from "next/link";

/** The ✕ out of Start a campaign (Carter, card #334): always top right, never a dead end. */
export function LeaveLink({ href, label }: { href: string; label: string }) {
  return (
    <Link
      href={href}
      aria-label={label}
      title={label}
      data-testid="start-leave"
      className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-md border border-border bg-surface px-3 text-sm font-semibold text-muted hover:bg-surface-2 hover:text-text sm:min-h-9"
    >
      <span aria-hidden className="text-base leading-none">✕</span>
      <span className="max-sm:sr-only">Leave</span>
    </Link>
  );
}
