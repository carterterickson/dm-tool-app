import { NameGenerator } from "../name-generator";
import { cultureNames, parsePairs } from "../names";
import { Chip, Empty, EntityName, SectionHead, type WbRow } from "../ui";

/** Cultures, languages and the name generator (F-02.03). */
export function PeoplesView({ worldId, rows, preview }: { worldId: string; rows: WbRow[]; preview?: boolean }) {
  const cultures = rows.filter((r) => r.type === "culture");
  const languages = rows.filter((r) => r.type === "language");
  const byId = new Map(rows.map((r) => [r.id, r]));
  return (
    <div className="flex flex-col gap-6">
      <section className="flex flex-col gap-3" aria-labelledby="namegen">
        <h2 id="namegen" className="eyebrow">
          Name generator
        </h2>
        <NameGenerator worldId={worldId} cultures={cultures} preview={preview} />
      </section>

      <section className="flex flex-col gap-3">
        <SectionHead title="Cultures" worldId={worldId} type="culture" count={cultures.length} />
        {cultures.length === 0 && <Empty>No cultures yet. Add one with a few sample names and the generator will sound like them.</Empty>}
        <ul className="grid gap-3 md:grid-cols-2">
          {cultures.map((c) => {
            const people = rows.filter((r) => (r.type === "npc" || r.type === "location") && r.fields.culture === c.id);
            const lang = c.fields.language ? byId.get(c.fields.language) : undefined;
            const names = cultureNames(c.fields);
            return (
              <li key={c.id} className="flex flex-col gap-2 rounded-lg border border-border bg-surface p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <EntityName worldId={worldId} row={c} className="text-lg" />
                  {c.status && <Chip>{c.status}</Chip>}
                </div>
                {c.summary && <p>{c.summary}</p>}
                <dl className="grid grid-cols-[7rem_1fr] gap-x-3 gap-y-1 text-sm">
                  {c.fields.values && (
                    <>
                      <dt className="text-muted">Values</dt>
                      <dd>{c.fields.values}</dd>
                    </>
                  )}
                  {c.fields.gameable && (
                    <>
                      <dt className="text-muted">At the table</dt>
                      <dd>{c.fields.gameable}</dd>
                    </>
                  )}
                  {lang && (
                    <>
                      <dt className="text-muted">Language</dt>
                      <dd>
                        <EntityName worldId={worldId} row={lang} />
                      </dd>
                    </>
                  )}
                  <dt className="text-muted">Name samples</dt>
                  <dd>
                    {names.given.length} given · {names.family.length} family · {names.place.length} place
                  </dd>
                </dl>
                <div className="flex flex-col gap-1">
                  <h3 className="text-xs font-semibold text-muted uppercase">People and places ({people.length})</h3>
                  {people.length === 0 ? (
                    <p className="text-sm text-muted">Set “Culture” on an NPC or place, or save a generated name.</p>
                  ) : (
                    <ul className="flex flex-wrap gap-x-3 gap-y-1 text-sm">
                      {people.slice(0, 12).map((p) => (
                        <li key={p.id}>
                          <EntityName worldId={worldId} row={p} />
                        </li>
                      ))}
                      {people.length > 12 && <li className="text-muted">+{people.length - 12} more</li>}
                    </ul>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      </section>

      <section className="flex flex-col gap-3">
        <SectionHead title="Languages" worldId={worldId} type="language" count={languages.length} />
        {languages.length === 0 && <Empty>No languages yet. A script, a few phrases and a short glossary go a long way.</Empty>}
        <ul className="grid gap-3 md:grid-cols-2">
          {languages.map((l) => {
            const words = [...parsePairs(l.fields.phrases), ...parsePairs(l.fields.glossary)];
            const spokenBy = cultures.filter((c) => c.fields.language === l.id);
            return (
              <li key={l.id} className="flex flex-col gap-2 rounded-lg border border-border bg-surface p-4">
                <EntityName worldId={worldId} row={l} className="text-lg" />
                {l.summary && <p>{l.summary}</p>}
                <p className="text-sm text-muted">
                  {[l.fields.script && `Script: ${l.fields.script}`, (l.fields.speakers || spokenBy.length) && `Spoken by ${[l.fields.speakers, ...spokenBy.map((c) => c.name)].filter(Boolean).join(", ")}`]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
                {words.length > 0 && (
                  <table className="text-sm">
                    <tbody>
                      {words.slice(0, 10).map((w, i) => (
                        <tr key={i} className="border-t border-border">
                          <td className="py-1 pr-3 font-medium italic">{w.term}</td>
                          <td className="py-1 text-muted">{w.meaning}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}
