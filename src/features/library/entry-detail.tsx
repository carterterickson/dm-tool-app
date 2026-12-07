import Link from "next/link";
import { entriesById, lorePagesUsing, otherPrintings } from "@/features/compendium/data";
import { KIND_LABEL } from "@/features/compendium/entry";
import { CompendiumEntryView } from "@/features/compendium/entry-cards";
import { AddToEncounter } from "@/features/encounters/add-to-encounter";
import { addMonsterToEncounter } from "@/features/encounters/actions";
import { myEncounters } from "@/features/encounters/data";
import { EntityTile } from "@/features/lore/type-tone";
import { bookPagesForEntry } from "./data";
import { FixPicture } from "./fix-picture";

const box = "flex flex-col gap-2 rounded-lg border border-border bg-surface p-4";

/**
 * One Library entry with "Used in your world" beside it (Verdigris Library A + C).
 * Shared by the Library's list-and-detail view and the /library/e/[id] page.
 * Returns null when the entry is missing or not visible.
 */
export async function EntryDetail({ id, headingLevel = 1 }: { id: string; headingLevel?: 1 | 2 }) {
  const e = (await entriesById([id])).get(id);
  if (!e) return null;
  const [printings, usedIn, encounters, fix] = await Promise.all([
    otherPrintings(e),
    lorePagesUsing(e),
    e.kind === "creature" ? myEncounters() : Promise.resolve(null),
    bookPagesForEntry(e.id),
  ]);
  const embedTag = e.kind === "creature" ? "stat" : e.kind === "spell" ? "spell" : e.kind === "magic_item" ? "item" : null;
  const H = headingLevel === 1 ? "h1" : "h2";
  return (
    <div className="@container">
    <div className="grid gap-4 @2xl:grid-cols-[minmax(0,1fr)_16rem]">
      <article className={`${box} gap-3 p-4 @2xl:p-5`} aria-labelledby="entry-name">
        <div className="flex flex-col gap-0.5">
          <span className="eyebrow">{KIND_LABEL[e.kind]}{e.source && ` · ${e.source}`}</span>
          <H id="entry-name" className={e.data ? "sr-only" : "text-2xl font-semibold tracking-tight"}>{e.name}</H>
        </div>
        <CompendiumEntryView e={e} />
        {encounters && <AddToEncounter libId={e.id} encounters={encounters} action={addMonsterToEncounter} />}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-border pt-3 text-sm text-muted">
          {e.data && (e.kind === "creature" || e.kind === "spell" || e.kind === "magic_item") && (
            <Link href={`/library/monsters?from=${e.id}`} className="font-medium text-accent underline-offset-2 hover:underline">Copy and modify as homebrew</Link>
          )}
          {fix && fix.pages.length > 0 && <FixPicture entryId={e.id} name={e.name} sourceId={fix.sourceId} pages={fix.pages} />}
          <span>
            Link it with <code>@{e.name}</code>
            {embedTag && <>, show it in full with <code>[[{embedTag}:{e.name}]]</code></>}
          </span>
        </div>
      </article>

      <aside className="flex min-w-0 flex-col gap-4" aria-label="Where it shows up">
        <section aria-labelledby="used-in" className={box}>
          <h2 id="used-in" className="eyebrow">Used in your world{usedIn.length > 0 && ` · ${usedIn.length}`}</h2>
          {usedIn.length === 0 ? (
            <p className="text-sm text-muted">Not on any lore page yet. Mention it with @ on a page and it shows up here.</p>
          ) : (
            <ul className="flex flex-col gap-1">
              {usedIn.map((l) => (
                <li key={l.id}>
                  <Link href={`/w/${l.world_id}/lore/${l.id}`} className="flex items-center gap-2 rounded-md p-1 text-sm hover:bg-surface-2">
                    <EntityTile type={l.type} name={l.name} size="sm" />
                    <span className="min-w-0 flex-1 truncate">{l.name}</span>
                    <span className="text-xs text-muted">{l.type}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
        {printings.length > 0 && (
          <section aria-labelledby="printings" className={box}>
            <h2 id="printings" className="eyebrow">Also in</h2>
            <ul className="flex flex-col gap-1 text-sm">
              {printings.map((p) => (
                <li key={p.id}>
                  <Link href={`/library/e/${p.id}`} className="text-accent underline-offset-2 hover:underline">{p.label || "Another printing"}</Link>
                </li>
              ))}
            </ul>
          </section>
        )}
      </aside>
    </div>
    </div>
  );
}
