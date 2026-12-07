import type { ReactNode } from "react";

/**
 * Cards with a clear header (Carter's pick A, "Divider header", Dec 7 2026, review #294):
 * title and its type label together on the left, status or the card's main control on the right,
 * a thin line under the header, then each part of the card in its own labelled spot, and the
 * card's buttons along the bottom.
 */
type Tone = "plain" | "dm";

const shell: Record<Tone, string> = {
  plain: "border-border bg-surface",
  dm: "border-dm-only-line bg-dm-only-soft",
};
const line: Record<Tone, string> = { plain: "border-border", dm: "border-dm-only-line" };

export function Card({ tone = "plain", label, warn, className = "", children }: { tone?: Tone; label?: string; warn?: boolean; className?: string; children: ReactNode }) {
  return (
    <article aria-label={label} data-tone={tone} className={`flex flex-col rounded-lg border ${warn ? "border-warn bg-surface" : shell[tone]} ${className}`}>
      {children}
    </article>
  );
}

/** Title + type label (+ more badges) on the left, `right` (status dropdown, Edit…) on the right. */
export function CardHeader({ title, type, badges, sub, right, tone = "plain" }: { title: ReactNode; type?: ReactNode; badges?: ReactNode; sub?: ReactNode; right?: ReactNode; tone?: Tone }) {
  return (
    <div className={`flex items-center justify-between gap-3 border-b px-3.5 py-2.5 ${line[tone]}`}>
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
          <span className="text-base leading-tight font-semibold">{title}</span>
          {type}
          {badges}
        </div>
        {sub && <div className="text-xs text-muted">{sub}</div>}
      </div>
      {right && <div className="flex shrink-0 items-center gap-2">{right}</div>}
    </div>
  );
}

export function CardBody({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`flex flex-col gap-3.5 px-3.5 py-3 text-sm ${className}`}>{children}</div>;
}

/** One part of a card under a small label: Impulse, Goals, Doom… */
export function CardPart({ label, children, className = "" }: { label: string; children: ReactNode; className?: string }) {
  return (
    <div className={`flex min-w-0 flex-col gap-1 ${className}`}>
      <span className="text-[11px] font-semibold tracking-wide text-muted uppercase">{label}</span>
      {children}
    </div>
  );
}

/** The card's buttons. `meta` (e.g. "Clock: The next wreck") sits at the far right. */
export function CardFooter({ children, meta }: { children?: ReactNode; meta?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-2 px-3.5 pb-3">
      {children}
      {meta && <span className="ml-auto text-xs text-muted">{meta}</span>}
    </div>
  );
}
