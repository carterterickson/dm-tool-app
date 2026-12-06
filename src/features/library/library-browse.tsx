import Link from "next/link";
import type { ReactNode } from "react";
import {
  button,
  buttonQuiet,
  card,
  input,
  select,
} from "@/components/ui/styles";
import {
  CRS,
  formatCr,
  hrefWith,
  KIND_GROUPS,
  KINDS,
  PAGE_SIZE,
  RARITIES,
  selHref,
  type Filters,
} from "./browse";
import { FilterSelect } from "@/components/ui/filter-select";
import type { BrowseRow } from "./data";

const KIND_ICON: Record<string, string> = {
  creature: "⚔",
  spell: "✦",
  magic_item: "◆",
  equipment: "⚒",
  rule: "§",
  condition: "◎",
  feat: "★",
  species: "☺",
  background: "✎",
};

/** The line under a name: CR, spell level or rarity, and the book. */
function meta(r: BrowseRow) {
  const bits = [
    r.kind === "creature" && r.cr !== null ? `CR ${formatCr(r.cr)}` : "",
    r.kind === "spell" && r.level !== null
      ? r.level === 0
        ? "Cantrip"
        : `Level ${r.level}`
      : "",
    r.kind === "magic_item" && r.rarity
      ? r.rarity.replace(/^./, (c) => c.toUpperCase())
      : "",
  ].filter(Boolean);
  return bits.join(" · ");
}

/**
 * Library browse (T-12.11): search, a grouped type dropdown, filters for the chosen type, the book,
 * and a page of results. A plain GET form, so it works without JavaScript and every view
 * has a link.
 */
export function LibraryBrowse({
  f,
  rows,
  total,
  sources,
  searchOnly,
  base = "/library",
  selected,
  narrow = false,
  footer,
}: {
  f: Filters;
  rows: BrowseRow[];
  total: number;
  sources: { id: string; title: string; kind: string }[];
  /** A text search with no filters: ranked results from search, not a sorted page. */
  searchOnly: boolean;
  /** Where the links point: the Library, or a preview page. */
  base?: string;
  /** List-and-detail mode: rows select an entry beside the list instead of opening its page. */
  selected?: string;
  /** In a side column: filters stack in two columns, and on laptops only the results scroll. */
  narrow?: boolean;
  /** Shown under the results, inside the scrolling part. */
  footer?: ReactNode;
}) {
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const book = sources.find((s) => s.id === f.book);
  const filters = (
    <div className={`grid grid-cols-2 gap-2 ${narrow ? "" : "sm:grid-cols-4"}`}>
      <label className="col-span-2 flex flex-col gap-1 text-xs font-medium text-muted">
        Book
        <select name="book" defaultValue={f.book} className={select}>
          <option value="">All books</option>
          {sources.map((s) => (
            <option key={s.id} value={s.id}>
              {s.title}
            </option>
          ))}
        </select>
      </label>
      {f.kind === "creature" && (
        <>
          <label className="flex flex-col gap-1 text-xs font-medium text-muted">
            CR from
            <select
              name="crMin"
              defaultValue={f.crMin ?? ""}
              className={select}
            >
              <option value="">Any</option>
              {CRS.map((c) => (
                <option key={c} value={c}>
                  {formatCr(c)}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-xs font-medium text-muted">
            CR to
            <select
              name="crMax"
              defaultValue={f.crMax ?? ""}
              className={select}
            >
              <option value="">Any</option>
              {CRS.map((c) => (
                <option key={c} value={c}>
                  {formatCr(c)}
                </option>
              ))}
            </select>
          </label>
        </>
      )}
      {f.kind === "spell" && (
        <label className="flex flex-col gap-1 text-xs font-medium text-muted">
          Level
          <select name="level" defaultValue={f.level ?? ""} className={select}>
            <option value="">Any</option>
            {Array.from({ length: 10 }, (_, i) => (
              <option key={i} value={i}>
                {i === 0 ? "Cantrip" : i}
              </option>
            ))}
          </select>
        </label>
      )}
      {f.kind === "magic_item" && (
        <label className="flex flex-col gap-1 text-xs font-medium text-muted">
          Rarity
          <select name="rarity" defaultValue={f.rarity} className={select}>
            <option value="">Any</option>
            {RARITIES.map((r) => (
              <option key={r} value={r}>
                {r.replace(/^./, (c) => c.toUpperCase())}
              </option>
            ))}
          </select>
        </label>
      )}
      <div className="flex items-end">
        <button className={`${buttonQuiet} w-full`}>Apply</button>
      </div>
    </div>
  );
  return (
    <div
      className={
        narrow ? "flex min-h-0 flex-1 flex-col gap-4" : "flex flex-col gap-4"
      }
    >
      <form
        // Remount when the applied filters change, so the uncontrolled fields show them
        // after a client-side navigation (Clear, a book link, the type dropdown).
        key={hrefWith(f, {}, base)}
        className="flex shrink-0 flex-col gap-3"
        role="search"
        action={base}
      >
        <div className="flex gap-2">
          <label htmlFor="q" className="sr-only">
            Search monsters, spells, items and rules
          </label>
          <input
            id="q"
            name="q"
            defaultValue={f.q}
            className={input}
            placeholder="Search: goblin, fireball, grappled…"
          />
          <button className={button}>Search</button>
        </div>
        <FilterSelect
          label="Type"
          name="kind"
          className={narrow ? "" : "sm:max-w-64"}
          value={f.kind}
          groups={[
            {
              options: [
                {
                  value: "",
                  label: "All types",
                  href: hrefWith(f, { kind: "" }, base),
                },
              ],
            },
            ...KIND_GROUPS.map((g) => ({
              label: g.label,
              options: g.kinds.map((k) => ({
                value: k,
                label:
                  `${KIND_ICON[k] ?? ""} ${KINDS.find((x) => x.value === k)?.plural ?? k}`.trim(),
                href: hrefWith(f, { kind: k }, base),
              })),
            })),
          ]}
        />

        {filters}
      </form>

      <section
        aria-labelledby="results-heading"
        className={
          narrow ? "flex min-h-0 flex-1 flex-col gap-2" : "flex flex-col gap-2"
        }
      >
        <div className="flex shrink-0 items-baseline justify-between gap-2">
          <h2 id="results-heading" className="eyebrow">
            {searchOnly
              ? `${rows.length} matches`
              : `${total.toLocaleString()} entries`}
            {book ? ` in ${book.title}` : ""}
          </h2>
          {(f.q || f.kind || f.book) && (
            <Link
              href={base}
              className="text-sm text-muted underline-offset-2 hover:underline"
            >
              Clear
            </Link>
          )}
        </div>
        <div
          data-testid="library-results"
          className={
            narrow
              ? "scroll-thin flex flex-col gap-3 lg:-mr-2 lg:min-h-0 lg:flex-1 lg:overflow-y-auto lg:overscroll-contain lg:pr-2"
              : "flex flex-col gap-3"
          }
        >
          {rows.length === 0 ? (
            <p className={`${card} text-sm text-muted`}>
              Nothing matches. Try fewer filters.
            </p>
          ) : (
            <ul className="stagger flex flex-col divide-y divide-border rounded-lg border border-border bg-surface">
              {rows.map((r) => (
                <li key={r.id}>
                  <Link
                    href={
                      selected !== undefined
                        ? selHref(f, r.id, base)
                        : `/library/e/${r.id}`
                    }
                    aria-current={selected === r.id ? "true" : undefined}
                    scroll={selected === undefined}
                    className={`flex items-start gap-3 px-3 py-2.5 hover:bg-surface-2 ${selected === r.id ? "bg-accent-soft hover:bg-accent-soft" : ""}`}
                  >
                    <span
                      aria-hidden
                      className="mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded border border-border bg-surface-2 text-xs"
                    >
                      {KIND_ICON[r.kind] ?? "•"}
                    </span>
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="flex items-baseline justify-between gap-2">
                        <span className="truncate font-medium">{r.name}</span>
                        <span className="shrink-0 text-xs text-muted tabular-nums">
                          {meta(r)}
                        </span>
                      </span>
                      <span className="truncate text-sm text-muted">
                        {r.summary}
                        {r.source
                          ? ` · ${r.sourceKind === "srd" ? "SRD" : r.source}`
                          : ""}
                      </span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
          {!searchOnly && pages > 1 && (
            <nav
              aria-label="Pages"
              className="flex items-center justify-between gap-2 text-sm"
            >
              {f.page > 1 ? (
                <Link
                  className={buttonQuiet}
                  href={hrefWith(f, { page: f.page - 1 }, base)}
                >
                  ← Previous
                </Link>
              ) : (
                <span />
              )}
              <span className="text-muted tabular-nums">
                Page {f.page} of {pages}
              </span>
              {f.page < pages ? (
                <Link
                  className={buttonQuiet}
                  href={hrefWith(f, { page: f.page + 1 }, base)}
                >
                  Next →
                </Link>
              ) : (
                <span />
              )}
            </nav>
          )}
          {footer}
        </div>
      </section>
    </div>
  );
}
