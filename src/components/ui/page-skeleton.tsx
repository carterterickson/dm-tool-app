/**
 * Loading placeholder shaped like a page: title, a row of chips and a few cards.
 * Keeps the layout steady while data streams in, instead of a lone line of grey text.
 * The label is read out to screen readers and shown small under the title bar.
 */
export function PageSkeleton({ label = "Loading…" }: { label?: string }) {
  return (
    <div role="status" aria-live="polite" className="mx-auto flex w-full max-w-3xl flex-col gap-4 px-4 py-6">
      <div className="flex items-center justify-between gap-3">
        <span className="skeleton h-7 w-44" />
        <span className="skeleton h-9 w-24" />
      </div>
      <p className="eyebrow">{label}</p>
      <div className="flex gap-2">
        <span className="skeleton h-7 w-16 rounded-full" />
        <span className="skeleton h-7 w-20 rounded-full" />
        <span className="skeleton h-7 w-14 rounded-full" />
      </div>
      <div className="grid gap-2 sm:grid-cols-2">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="flex flex-col gap-2 rounded-lg border border-border bg-surface p-3">
            <span className="skeleton h-4 w-1/2" />
            <span className="skeleton h-3 w-4/5" />
          </div>
        ))}
      </div>
    </div>
  );
}
