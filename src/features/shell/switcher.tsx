"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";

type Option = { href: string; label: string };

/**
 * A native select that navigates. Native = big, familiar picker on phones.
 * Styled as text, like the prototype's title block: the world sits in the small
 * eyebrow line, the campaign is the bold title under it.
 */
export function Switcher({
  label,
  value,
  options,
  placeholder,
  variant = "title",
  homeHref,
  more,
}: {
  label: string;
  value: string;
  options: Option[];
  placeholder?: string;
  variant?: "eyebrow" | "title";
  /** When set, the name is a link to this page and only the chevron opens the picker. */
  homeHref?: string;
  /** A second, labelled set of choices below the main ones (other worlds under the campaigns). */
  more?: { label: string; options: Option[] };
}) {
  const router = useRouter();
  const pathname = usePathname();
  const text =
    variant === "eyebrow"
      ? "eyebrow min-h-5 hover:text-text"
      : "min-h-6 text-[15px] leading-tight font-semibold tracking-tight text-text sm:text-[17px]";
  const chevron = (
    <svg viewBox="0 0 10 6" aria-hidden="true" className="pointer-events-none absolute right-0.5 size-2.5 text-muted" fill="none" stroke="currentColor" strokeWidth="1.5">
      <path d="m1 1 4 4 4-4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
  if (homeHref) {
    const current = options.find((o) => o.href === value);
    return (
      <div className="flex min-w-0 max-w-full items-center gap-0.5 self-start">
        <Link
          href={homeHref}
          aria-current={pathname === homeHref ? "page" : undefined}
          title={`${current?.label ?? label} home`}
          className={`${text} truncate rounded-sm hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent`}
        >
          {current?.label ?? label}
        </Link>
        <label className="relative flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-sm hover:bg-surface-2">
          <span className="sr-only">Switch {label.toLowerCase()}</span>
          <select
            aria-label={`Switch ${label.toLowerCase()}`}
            value={value}
            onChange={(e) => e.target.value && router.push(e.target.value)}
            className="absolute inset-0 cursor-pointer appearance-none bg-transparent text-transparent focus-visible:outline-2 focus-visible:outline-accent"
          >
            {options.map((o) => (
              <option key={o.href} value={o.href} className="text-text">
                {o.label}
              </option>
            ))}
          </select>
          <span className="relative size-2.5">{chevron}</span>
        </label>
      </div>
    );
  }
  return (
    <label className="relative flex min-w-0 max-w-full items-center self-start">
      <span className="sr-only">{label}</span>
      <select
        aria-label={label}
        value={value}
        onChange={(e) => e.target.value && router.push(e.target.value)}
        className={`${text} w-full min-w-0 max-w-full cursor-pointer [field-sizing:content] appearance-none truncate rounded-sm bg-transparent pr-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent`}
      >
        {placeholder && <option value="">{placeholder}</option>}
        {options.map((o) => (
          <option key={o.href} value={o.href}>
            {o.label}
          </option>
        ))}
        {more && more.options.length > 0 && (
          <optgroup label={more.label}>
            {more.options.map((o) => (
              <option key={o.href} value={o.href}>
                {o.label}
              </option>
            ))}
          </optgroup>
        )}
      </select>
      <svg
        viewBox="0 0 10 6"
        aria-hidden="true"
        className="pointer-events-none absolute right-0.5 size-2.5 text-muted"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
      >
        <path d="m1 1 4 4 4-4" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </label>
  );
}
