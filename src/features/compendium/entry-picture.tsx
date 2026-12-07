/** A Library entry's own picture, beside its name. Nothing when it has none. */
export function EntryPicture({ src, name }: { src?: string; name: string }) {
  if (!src) return null;
  // eslint-disable-next-line @next/next/no-img-element -- a small inline data URL; next/image adds nothing here
  return <img loading="lazy" decoding="async" src={src} alt={`Picture of ${name}`} className="size-24 shrink-0 rounded-md border border-border bg-surface-2 object-contain sm:size-28" />;
}
