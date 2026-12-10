"use client";

// Run's scene-like block (Carter's picks on #400, Dec 8): a big top-down map first, the read-aloud
// under it, then section tabs. Each section says what the players can see, and has a card for every
// NPC, creature and object found there: who they are, how they sound, their lines, and a DM-only box.

import { useState, type ReactNode } from "react";
import { SceneMap } from "@/features/blocks/scene-map";
import { THING_KIND_LABEL, type Scene, type Thing } from "@/features/blocks/scene";

export function SceneSections({ scene, readAloud, openEntry, fit, all }: { scene: Scene; readAloud: ReactNode; openEntry: (id: string) => void; fit?: boolean; /** Guided Run (#464): every section in order, like a book's keyed areas, instead of tabs. */ all?: boolean }) {
  const [at, setAt] = useState(0);
  const i = Math.min(at, scene.sections.length - 1);
  const sec = scene.sections[i];
  if (all) {
    return (
      <div className="@container flex flex-col gap-5">
        <figure aria-label="Area map" className="scene-map aspect-[12/5] max-h-80 w-full overflow-hidden rounded-lg border border-border" style={{ background: `var(--m-g-${scene.ground})` }}>
          <SceneMap
            scene={scene}
            active={i}
            onPick={(k) => {
              setAt(k);
              document.getElementById(`spot-${k + 1}`)?.scrollIntoView({ block: "start", behavior: "smooth" });
            }}
            className="h-full"
            label={`Map: ${scene.sections.map((s, k) => `${k + 1} ${s.name}`).join(", ")}`}
          />
        </figure>
        {readAloud}
        {scene.sections.map((s, k) => (
          <section key={k} id={`spot-${k + 1}`} aria-labelledby={`spot-${k + 1}-h`} className="flex scroll-mt-4 flex-col gap-2.5">
            <h3 id={`spot-${k + 1}-h`} className="flex items-center gap-2.5 text-lg font-semibold">
              <span aria-hidden className="grid size-7 shrink-0 place-items-center rounded-full bg-text text-sm font-bold text-bg">{k + 1}</span>
              {s.name}
            </h3>
            {s.seen && (
              <div className="ra-box">
                <p className="ra-label">When they get here</p>
                <p>{s.seen}</p>
              </div>
            )}
            {s.things.length > 0 && (
              <ul aria-label={`In ${s.name}`} className="grid gap-2 @3xl:grid-cols-2">
                {s.things.map((t, j) => (
                  <ThingCard key={j} t={t} openEntry={openEntry} />
                ))}
              </ul>
            )}
          </section>
        ))}
      </div>
    );
  }
  return (
    <div className="@container flex flex-col gap-4">
      <figure aria-label="Area map" className={`scene-map overflow-hidden rounded-lg border border-border ${fit ? "max-h-52" : "max-h-96"} aspect-[12/5] w-full`} style={{ background: `var(--m-g-${scene.ground})` }}>
        <SceneMap scene={scene} active={i} onPick={setAt} className="h-full" label={`Map: ${scene.sections.map((s, k) => `${k + 1} ${s.name}`).join(", ")}`} />
      </figure>
      {readAloud}
      <div role="tablist" aria-label="Sections" className="flex border-b border-border">
        {scene.sections.map((s, k) => (
          <button
            key={k}
            type="button"
            role="tab"
            id={`section-tab-${k}`}
            aria-selected={k === i}
            aria-controls="section-panel"
            onClick={() => setAt(k)}
            title={s.name}
            className={`-mb-px flex min-h-11 min-w-0 flex-1 items-center justify-center gap-1.5 border-b-2 px-2 text-sm sm:min-h-10 sm:flex-none sm:justify-start sm:px-3 ${k === i ? "border-accent font-semibold text-text" : "border-transparent text-muted hover:text-text"}`}
          >
            <span className={`grid size-5 shrink-0 place-items-center rounded-full text-xs font-bold ${k === i ? "bg-lifeline text-lifeline-text" : "bg-surface-2 text-text"}`}>{k + 1}</span>
            <span className="hidden truncate sm:inline">{s.name}</span>
          </button>
        ))}
      </div>
      <section id="section-panel" role="tabpanel" aria-labelledby={`section-tab-${i}`} className="flex flex-col gap-3">
        <h3 className="text-lg font-semibold sm:hidden">
          {i + 1}. {sec.name}
        </h3>
        {sec.seen && <p className="max-w-prose font-display text-lg leading-relaxed text-pretty">{sec.seen}</p>}
        {sec.things.length > 0 && (
          <ul aria-label={`In ${sec.name}`} className="grid gap-2 @3xl:grid-cols-2">
            {sec.things.map((t, k) => (
              <ThingCard key={k} t={t} openEntry={openEntry} />
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

const DOT: Record<Thing["kind"], string> = { npc: "var(--m-npc)", creature: "var(--m-foe)", object: "var(--m-object)" };

function ThingCard({ t, openEntry }: { t: Thing; openEntry: (id: string) => void }) {
  return (
    <li className="scene-map flex flex-col gap-1.5 rounded-lg border border-border bg-surface p-3 text-sm">
      <p className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
        <span aria-hidden className={`inline-block size-3 shrink-0 ${t.kind === "object" ? "rotate-45 rounded-[2px]" : "rounded-full"}`} style={{ background: DOT[t.kind] }} />
        {t.id ? (
          <button type="button" onClick={() => openEntry(t.id!)} className="font-semibold text-accent hover:underline">
            {t.name}
          </button>
        ) : (
          <b className="font-semibold">{t.name}</b>
        )}
        <span className="text-xs text-muted">{THING_KIND_LABEL[t.kind]}</span>
      </p>
      {t.who &&
        (t.kind === "object" ? (
          <p className="leading-snug">{t.who}</p>
        ) : (
          <div className="ra-box text-base">
            <p className="ra-label">Describe {t.kind === "npc" ? "them" : "it"}</p>
            <p>{t.who}</p>
          </div>
        ))}
      {t.voice && (
        <p className="leading-snug">
          <span className="text-muted">Voice: </span>
          {t.voice}
        </p>
      )}
      {t.lines.length > 0 && (
        <ul aria-label={`${t.name}'s lines`} className="flex flex-col gap-1">
          {t.lines.map((l, k) => (
            <li key={k} className="font-display text-base leading-snug italic">
              &ldquo;{l.replace(/^["“]|["”]$/g, "")}&rdquo;
            </li>
          ))}
        </ul>
      )}
      {t.dm && (
        <p className="rounded-md border border-dm-only-line bg-dm-only-soft px-2 py-1.5 text-xs leading-snug">
          <b className="text-dm-only">DM only: </b>
          {t.dm}
        </p>
      )}
    </li>
  );
}
