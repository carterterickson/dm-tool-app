import type { ReactNode } from "react";

/**
 * Designed empty state: a small illustrated vignette (the icon on a gold-ringed plate with
 * twinkling sparks), a line of DM voice, a short title and one hint.
 * New accounts see these on almost every page, so they set the app's tone.
 *
 * `compact` is the one-line version for lists inside a section (no vignette, no quip).
 */
export type EmptyIcon =
  | "lore"
  | "story"
  | "fight"
  | "map"
  | "image"
  | "people"
  | "calendar"
  | "book"
  | "inbox"
  | "world"
  | "spark";

const paths: Record<EmptyIcon, ReactNode> = {
  lore: <path d="M5 4h9a2 2 0 0 1 2 2v14H7a2 2 0 0 1-2-2zM5 18a2 2 0 0 1 2-2h9M9 8h4" />,
  story: <path d="M6 4h12v16l-6-4-6 4zM9 9h6" />,
  fight: <path d="m5 5 9 9M14 19l5-5M5 5h3v3M19 5l-9 9M10 19l-5-5M19 5h-3v3" />,
  map: <path d="m4 6 5-2 6 2 5-2v14l-5 2-6-2-5 2zM9 4v14M15 6v14" />,
  image: <path d="M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4M15 9h.01" />,
  people: <path d="M9 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM3 19a6 6 0 0 1 12 0M16 5a3 3 0 0 1 0 6M18 19a6 6 0 0 0-2.5-4.9" />,
  calendar: <path d="M4 6h16v14H4zM4 10h16M8 3v5M16 3v5" />,
  book: <path d="M4 5a2 2 0 0 1 2-2h5v17H6a2 2 0 0 0-2 1zM20 5a2 2 0 0 0-2-2h-5v17h5a2 2 0 0 1 2 1z" />,
  inbox: <path d="M4 13 6.5 5h11L20 13v6H4zM4 13h5l1 2h4l1-2h5" />,
  world: <path d="M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM3 12h18M12 3c2.5 2.5 3.5 5.5 3.5 9s-1 6.5-3.5 9c-2.5-2.5-3.5-5.5-3.5-9s1-6.5 3.5-9z" />,
  spark: <path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M6 18l2.5-2.5M15.5 8.5 18 6" />,
};

/** One line of DM voice per kind of empty page. Plain title and hint still say what to do. */
const quips: Record<EmptyIcon, string> = {
  lore: "Every legend starts on a blank page.",
  story: "The tale hasn't been told yet.",
  fight: "All quiet on the battlefield. For now.",
  map: "Here be nothing yet. Not even dragons.",
  image: "The gallery walls are bare.",
  people: "The tavern is suspiciously quiet.",
  calendar: "Nothing on the calendar. The road is waiting.",
  book: "The shelves are bare and a little dusty.",
  inbox: "No ravens today.",
  world: "A world waiting to be made.",
  spark: "Nothing here yet. Something will turn up.",
};

/** The large empty-state art: icon on a plate inside a dashed gold ring, three sparks around it. */
function Vignette({ icon }: { icon: EmptyIcon }) {
  return (
    <span aria-hidden="true" className="relative grid size-24 place-items-center">
      <svg viewBox="0 0 96 96" className="absolute inset-0 size-full" fill="none">
        <circle cx="48" cy="48" r="38" stroke="var(--gold)" strokeWidth="1.5" strokeDasharray="2 5" strokeLinecap="round" />
        <path className="vignette-spark" d="M82 18v8M78 22h8" stroke="var(--gold)" strokeWidth="1.5" strokeLinecap="round" />
        <path className="vignette-spark" d="M13 64v6M10 67h6" stroke="var(--accent)" strokeWidth="1.5" strokeLinecap="round" />
        <path className="vignette-spark" d="M76 80v5M73.5 82.5h5" stroke="var(--gold)" strokeWidth="1.5" strokeLinecap="round" />
      </svg>
      <span className="hatch grid size-14 place-items-center rounded-full border border-border text-accent">
        <svg viewBox="0 0 24 24" className="size-7" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
          {paths[icon]}
        </svg>
      </span>
    </span>
  );
}

function Glyph({ icon, size }: { icon: EmptyIcon; size: "sm" | "lg" }) {
  return (
    <span
      aria-hidden="true"
      className={`hatch grid shrink-0 place-items-center rounded-md border border-border text-accent ${size === "lg" ? "size-12" : "size-8"}`}
    >
      <svg
        viewBox="0 0 24 24"
        className={size === "lg" ? "size-6" : "size-4"}
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        {paths[icon]}
      </svg>
    </span>
  );
}

export function EmptyState({
  icon = "spark",
  title,
  hint,
  action,
  compact,
  quip,
  className = "",
}: {
  icon?: EmptyIcon;
  title: ReactNode;
  hint?: ReactNode;
  action?: ReactNode;
  compact?: boolean;
  /** A line of flavour above the title. Defaults to one per icon; pass false for none. */
  quip?: string | false;
  className?: string;
}) {
  if (compact) {
    return (
      <div className={`flex items-center gap-3 rounded-md border border-dashed border-border bg-surface px-4 py-2.5 ${className}`}>
        <Glyph icon={icon} size="sm" />
        <div className="flex min-w-0 flex-col">
          <p className="text-sm font-semibold">{title}</p>
          {hint && <p className="text-sm text-muted">{hint}</p>}
        </div>
        {action && <div className="ml-auto shrink-0">{action}</div>}
      </div>
    );
  }
  return (
    <div className={`flex flex-col items-center gap-3 rounded-lg border border-dashed border-border bg-surface px-6 py-8 text-center ${className}`}>
      <Vignette icon={icon} />
      <div className="flex max-w-md flex-col gap-1">
        {quip !== false && <p className="font-display text-base italic text-muted">{quip ?? quips[icon]}</p>}
        <p className="font-semibold">{title}</p>
        {hint && <p className="text-sm text-muted">{hint}</p>}
      </div>
      {action}
    </div>
  );
}

/** Splits "No arcs yet. Add one, then…" into a title and a hint. */
export function splitEmptyText(text: string): { title: string; hint?: string } {
  const i = text.indexOf(". ");
  if (i < 0) return { title: text };
  return { title: text.slice(0, i + 1), hint: text.slice(i + 2) };
}
