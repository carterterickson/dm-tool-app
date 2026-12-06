import type { Dump } from "./build";
import { ExportButton } from "./export-button";

/** The export page body, shared by the real route and the preview. */
export function ExportPanel({ worldId, worldName, sample }: { worldId: string; worldName: string; sample?: Dump }) {
  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-5 px-4 py-6">
      <header className="flex flex-col gap-1">
        <p className="eyebrow">{worldName}</p>
        <h1 className="text-2xl font-semibold tracking-tight">Export</h1>
        <p className="text-muted">Your world is yours. Download all of it, any time, free.</p>
      </header>
      <ExportButton worldId={worldId} sample={sample} />
      <section className="flex flex-col gap-2 rounded-lg border border-border bg-surface p-4 text-sm">
        <h2 className="font-semibold">What’s in the zip</h2>
        <ul className="flex list-disc flex-col gap-1 pl-5">
          <li>
            <span className="font-medium">lore/</span>: one Markdown file per entry, by type. Links between entries become [[wikilinks]], so the folder opens as an
            Obsidian vault.
          </li>
          <li>Each file’s frontmatter holds every field. DM-only notes come last, under a “dm-only” line.</li>
          <li>
            <span className="font-medium">world.json</span>: every table for this world, row for row: campaigns, sessions, links, maps, handouts and more.
          </li>
          <li>
            <span className="font-medium">assets/</span>: your uploaded images, maps and handouts.
          </li>
        </ul>
        <p className="text-muted">The zip is built in your browser, so a big world takes a moment. Keep this tab open until it downloads.</p>
      </section>
    </div>
  );
}
