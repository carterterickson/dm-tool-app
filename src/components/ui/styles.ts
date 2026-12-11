// Field Kit + Cadence layer: pill buttons, 10px fields, 16px cards, hairline borders. Numbers: DESIGN.md.
const focus =
  "focus-visible:outline-2 focus-visible:outline-offset-[3px] focus-visible:outline-accent";

export const button = `inline-flex min-h-11 shrink-0 items-center justify-center whitespace-nowrap rounded-full border border-accent bg-accent px-4 text-sm font-semibold sm:min-h-9 sm:px-3.5 text-accent-text transition hover:opacity-90 disabled:opacity-50 ${focus}`;
export const buttonQuiet = `inline-flex min-h-11 shrink-0 items-center justify-center whitespace-nowrap rounded-full border border-border bg-surface px-4 text-sm font-semibold sm:min-h-9 sm:px-3.5 text-text transition hover:bg-surface-2 ${focus}`;
export const input = `min-h-11 w-full rounded-md border border-border bg-surface px-3 text-base sm:min-h-9 sm:text-sm text-text placeholder:text-muted ${focus}`;
export const card = "rounded-lg border border-border bg-surface p-[var(--pad-card)] transition-colors";
/** A page-level panel: 22px corners, fluid padding and the one card shadow (DESIGN.md, Parts). */
export const panel = "rounded-xl border border-border bg-surface p-[var(--pad-panel)] shadow-card";
/** A progress bar: track and fill (the fill takes an inline width). */
export const progressTrack = "h-1.5 w-full overflow-hidden rounded-full bg-surface-2";
export const progressFill = "h-full rounded-full bg-spark";
export const select = `min-h-11 w-full rounded-md border border-border bg-surface px-2 text-base sm:min-h-9 sm:text-sm text-text ${focus}`;
export const textarea = `w-full rounded-md border border-border bg-surface px-3 py-2 text-base leading-relaxed text-text placeholder:text-muted ${focus}`;
export const label = "flex flex-col gap-1 text-sm font-medium";

/** Prototype building blocks (classes live in globals.css). */
export const eyebrow = "eyebrow";
