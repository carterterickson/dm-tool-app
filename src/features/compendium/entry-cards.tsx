import {
  itemLine,
  spellLine,
  toGenericCard,
  toItemCard,
  toSpellCard,
  KIND_LABEL,
  safeImage,
  type ItemCard,
  type ShownEntry,
  type SpellCard,
} from "./entry";
import type { MonsterData } from "./monster";
import { Markdown } from "@/lib/markdown";
import { StatBlock } from "./stat-block";
import { EntryPicture } from "./entry-picture";

function Paragraphs({ text }: { text: string }) {
  return (
    <>
      {text
        .split(/\n+/)
        .map((p) => p.trim())
        .filter(Boolean)
        .map((p, i) => (
          <p key={i}>{p}</p>
        ))}
    </>
  );
}

const shell =
  "flex flex-col gap-2 rounded-lg border border-border bg-surface px-4 py-3 text-sm leading-relaxed";

/** A spell as the book prints it: header line, the four stats, then the text (T-12.10). */
export function SpellCardView({
  s,
  source,
  image,
}: {
  s: SpellCard;
  source?: string;
  image?: string;
}) {
  const comps =
    s.components.join(", ") + (s.material ? ` (${s.material})` : "");
  return (
    <section className={shell} aria-label={`Spell: ${s.name}`}>
      <header className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <h3 className="text-base font-semibold">{s.name}</h3>
          <p className="text-muted italic">
            {spellLine(s)}
            {s.classes.length ? ` (${s.classes.join(", ")})` : ""}
          </p>
        </div>
        <EntryPicture src={image} name={s.name} />
      </header>
      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5">
        {(
          [
            ["Casting Time", s.casting_time],
            ["Range", s.range],
            ["Components", comps],
            ["Duration", s.duration],
          ] as const
        )
          .filter(([, v]) => v)
          .map(([k, v]) => (
            <div key={k} className="contents">
              <dt className="font-semibold">{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
      </dl>
      <Paragraphs text={s.description} />
      {s.higher_level && <Paragraphs text={s.higher_level} />}
      {source && <p className="text-xs text-muted">{source}</p>}
    </section>
  );
}

/** A magic item: type and rarity line, then the text. */
export function ItemCardView({ i, source, image }: { i: ItemCard; source?: string; image?: string }) {
  return (
    <section className={shell} aria-label={`Magic item: ${i.name}`}>
      <header className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <h3 className="text-base font-semibold">{i.name}</h3>
          <p className="text-muted italic">{itemLine(i)}</p>
        </div>
        <EntryPicture src={image} name={i.name} />
      </header>
      <Paragraphs text={i.description} />
      {source && <p className="text-xs text-muted">{source}</p>}
    </section>
  );
}

/** Any compendium entry: a stat block, spell card or item card, or its name and page. */
export function CompendiumEntryView({ e }: { e: ShownEntry }) {
  if (!e.data)
    return (
      <p className="rounded-md border border-dashed border-border px-3 py-2 text-sm text-muted">
        {e.name}: {e.source || e.summary}. Only the name and page are in your
        library.
      </p>
    );
  if (e.kind === "spell")
    return <SpellCardView s={toSpellCard(e.data)} source={e.source} image={safeImage(e.data.image)} />;
  if (e.kind === "magic_item")
    return <ItemCardView i={toItemCard(e.data)} source={e.source} image={safeImage(e.data.image)} />;
  if (e.kind !== "creature") {
    const g = toGenericCard(e.data);
    return (
      <section
        className={shell}
        aria-label={`${KIND_LABEL[e.kind]}: ${e.name}`}
      >
        <h3 className="text-base font-semibold">{g.name || e.name}</h3>
        {g.facts.length > 0 && (
          <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5">
            {g.facts.map(([k, v]) => (
              <div key={k} className="contents">
                <dt className="font-semibold">{k}</dt>
                <dd>{v}</dd>
              </div>
            ))}
          </dl>
        )}
        {g.description && <Markdown text={g.description} />}
        {e.source && <p className="text-xs text-muted">{e.source}</p>}
      </section>
    );
  }
  return <StatBlock m={e.data as unknown as MonsterData} source={e.source} />;
}
