import Link from "next/link";

/** Assets ▸ Library | AI pictures | 3D models (pick 1 C: the 3D queue lives inside Assets, no new sidebar item). */
export function AssetTabs({ worldId, active, waiting = 0 }: { worldId: string; active: "library" | "models" | "pictures"; waiting?: number }) {
  const tabs = [
    { key: "library", label: "Library", href: `/w/${worldId}/assets` },
    { key: "pictures", label: "AI pictures", href: `/w/${worldId}/assets/pictures` },
    { key: "models", label: "3D models", href: `/w/${worldId}/assets/models`, badge: waiting },
  ] as const;
  return (
    <nav aria-label="Assets sections" className="flex gap-1 px-4 pt-4 shadow-[inset_0_-1px_0_var(--border)] sm:px-6">
      {tabs.map((t) => {
        const on = t.key === active;
        return (
          <Link
            key={t.key}
            href={t.href}
            aria-current={on ? "page" : undefined}
            className={`-mb-px inline-flex min-h-11 items-center gap-2 border-b-2 px-3 text-sm font-medium sm:min-h-9 ${on ? "border-accent text-text" : "border-transparent text-muted hover:text-text"}`}
          >
            {t.label}
            {"badge" in t && t.badge > 0 && (
              <span className="rounded-full bg-warn/15 px-1.5 text-xs font-semibold text-warn" aria-label={`${t.badge} waiting`}>
                {t.badge}
              </span>
            )}
          </Link>
        );
      })}
    </nav>
  );
}
