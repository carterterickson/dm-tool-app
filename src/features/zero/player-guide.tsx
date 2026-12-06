import Link from "next/link";
import { card } from "@/components/ui/styles";
import { BUILD_STEPS, pickedConflicts } from "./build";
import { listLines } from "./zero";

type Row = { id: string; name: string; summary: string; fields?: Record<string, string> };

const Block = ({ title, text }: { title: string; text?: string }) =>
  text?.trim() ? (
    <div className="flex flex-col gap-1">
      <h2 className="eyebrow">{title}</h2>
      <p className="whitespace-pre-line">{text}</p>
    </div>
  ) : null;

/** The campaign guide as players see it (T-02.02.01): no names on lines and veils. */
export function PlayerGuide({ guide, truths, houseRules, wikiHref, pitchHref }: { guide: Row | null; truths: Row[]; houseRules: Row[]; wikiHref: (id: string) => string; pitchHref?: (type: string) => string }) {
  const f = guide?.fields ?? {};
  const lines = listLines(f.lines);
  const veils = listLines(f.veils);
  if (!guide) return <p className="rounded-lg border border-dashed border-border p-4 text-sm text-muted">Your DM hasn’t shared a campaign guide yet.</p>;
  return (
    <div className="flex flex-col gap-5">
      {guide.summary && <p className="text-lg">{guide.summary}</p>}
      <Block title="Tone" text={f.tone} />
      <BuiltTogether f={f} />
      {pitchHref && <BringCard pitchHref={pitchHref} />}
      {truths.length > 0 && (
        <div className="flex flex-col gap-1">
          <h2 className="eyebrow">What everyone knows</h2>
          <ul className="flex list-disc flex-col gap-1 pl-5">
            {truths.map((t) => (
              <li key={t.id}>
                <Link href={wikiHref(t.id)} className="hover:underline">
                  {t.name}
                </Link>
                {t.summary && <span className="text-muted"> · {t.summary}</span>}
              </li>
            ))}
          </ul>
        </div>
      )}
      <Block title="Character creation" text={f.char_rules} />
      {houseRules.length > 0 && (
        <div className="flex flex-col gap-1">
          <h2 className="eyebrow">House rules</h2>
          <ul className="flex list-disc flex-col gap-1 pl-5">
            {houseRules.map((r) => (
              <li key={r.id}>
                <span className="font-medium">{r.name}</span>
                {r.summary && <span className="text-muted"> · {r.summary}</span>}
              </li>
            ))}
          </ul>
        </div>
      )}
      <Block title="Table rules" text={f.table_rules} />
      <Block title="Schedule" text={f.schedule} />
      {(lines.length > 0 || veils.length > 0 || f.x_card) && (
        <section className={`${card} flex flex-col gap-3`} aria-labelledby="safety-h">
          <h2 id="safety-h" className="font-semibold">
            Keeping the table fun for everyone
          </h2>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <h3 className="eyebrow">Lines: never in the game</h3>
              {lines.length ? (
                <ul className="mt-1 list-disc pl-5">
                  {lines.map((l) => (
                    <li key={l}>{l}</li>
                  ))}
                </ul>
              ) : (
                <p className="mt-1 text-sm text-muted">None yet.</p>
              )}
            </div>
            <div>
              <h3 className="eyebrow">Veils: off screen only</h3>
              {veils.length ? (
                <ul className="mt-1 list-disc pl-5">
                  {veils.map((l) => (
                    <li key={l}>{l}</li>
                  ))}
                </ul>
              ) : (
                <p className="mt-1 text-sm text-muted">None yet.</p>
              )}
            </div>
          </div>
          <Block title="Pausing a scene" text={f.x_card} />
          <Block title="Check-ins" text={f.check_ins} />
          <p className="text-sm text-muted">Want to add something? Tell your DM privately. It goes on the list without your name.</p>
        </section>
      )}
    </div>
  );
}

/** What the table built at Session −1/0 (src/features/zero/build.ts). */
function BuiltTogether({ f }: { f: Record<string, string> }) {
  const features = listLines(f.features);
  const picked = pickedConflicts(f);
  const conflicts = picked.length ? picked : listLines(f.conflicts);
  if (!f.genre?.trim() && !features.length && !conflicts.length) return null;
  return (
    <section aria-labelledby="built-h" className="flex flex-col gap-3">
      <h2 id="built-h" className="font-semibold">
        What we built together{f.genre_name?.trim() ? `: ${f.genre_name.trim()}` : ""}
      </h2>
      <Block title="Genre statement" text={f.genre} />
      {features.length > 0 && (
        <div className="flex flex-col gap-1">
          <h3 className="eyebrow">Setting features</h3>
          <ul className="flex list-disc flex-col gap-1 pl-5">
            {features.map((x) => (
              <li key={x}>{x}</li>
            ))}
          </ul>
        </div>
      )}
      {conflicts.length > 0 && (
        <div className="flex flex-col gap-1">
          <h3 className="eyebrow">{picked.length ? "Conflicts we start with" : "Conflicts"}</h3>
          <ul className="flex list-disc flex-col gap-1 pl-5">
            {conflicts.map((x) => (
              <li key={x}>
                {x}
                {x === f.session_one && <span className="text-muted"> · session 1</span>}
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

/** The player's half of Session −1/0: what to bring, with a way to send it ahead from a phone. */
function BringCard({ pitchHref }: { pitchHref: (type: string) => string }) {
  const steps = BUILD_STEPS.filter((s) => s.each);
  return (
    <section aria-labelledby="bring-h" className={`${card} flex flex-col gap-2`}>
      <h2 id="bring-h" className="font-semibold">
        Bring to session zero
      </h2>
      <p className="text-sm text-muted">We build the world together. Think about these before we meet, or send them ahead as pitches.</p>
      <ul className="flex flex-col gap-1.5 text-sm">
        {steps.map((s) => (
          <li key={s.key} className="flex flex-wrap items-baseline gap-x-2">
            <span className="font-medium">{s.title}:</span>
            <span>{s.each}</span>
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap gap-2 pt-1">
        {[
          ["faction", "Pitch a faction"],
          ["npc", "Pitch an NPC"],
          ["location", "Pitch a place"],
        ].map(([t, l]) => (
          <Link key={t} href={pitchHref(t)} className="inline-flex min-h-11 sm:min-h-9 items-center rounded-md border border-border px-3 text-sm font-medium hover:bg-surface-2">
            {l}
          </Link>
        ))}
      </div>
    </section>
  );
}
