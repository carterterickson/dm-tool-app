"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { Dialog } from "@/components/ui/dialog";
import { button, buttonQuiet, textarea } from "@/components/ui/styles";
import { makeMapPicture, mapPictureReady } from "./ai-map";
import { imageSize } from "./builder/doc";
import { renderBuild } from "./builder/render";
import { fromTemplate, TEMPLATES } from "./builder/templates";

type Ready = { ready: true; left: number } | { ready: false; why: string } | null;

/**
 * "New map" (Stage 8, option B): one sheet with the three ways to get a map. Import goes to
 * Assets' add screen set to maps; Build here opens the map maker on a template; AI picture
 * paints one from a description.
 */
export function NewMapButton({ worldId, importHref, buildHref, open: startOpen = false }: { worldId: string; importHref: string; buildHref: string; open?: boolean }) {
  const [open, setOpen] = useState(startOpen);
  return (
    <>
      <button type="button" className={button} onClick={() => setOpen(true)}>
        New map
      </button>
      <Dialog open={open} onClose={() => setOpen(false)} title="New map" side="right">
        {open && <NewMapChoices worldId={worldId} importHref={importHref} buildHref={buildHref} />}
      </Dialog>
    </>
  );
}

export function NewMapChoices({ worldId, importHref, buildHref }: { worldId: string; importHref: string; buildHref: string }) {
  const router = useRouter();
  const [ready, setReady] = useState<Ready>(null);
  const [subject, setSubject] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    let live = true;
    mapPictureReady()
      .then((r) => live && setReady(r))
      .catch(() => live && setReady({ ready: false, why: "AI pictures aren't available." }));
    return () => {
      live = false;
    };
  }, []);

  async function paint() {
    setBusy(true);
    setError("");
    const r = await makeMapPicture({ worldId, subject }).catch(() => ({ ok: false as const, error: "Couldn't make a picture. Try again." }));
    setBusy(false);
    if (!r.ok) return setError(r.error);
    router.push(`/w/${worldId}/maps/${r.mapId}`);
  }

  return (
    <div className="flex flex-col gap-6">
      <section className="flex flex-col gap-2" aria-labelledby="nm-import">
        <h3 id="nm-import" className="font-semibold">
          Import
        </h3>
        <p className="text-sm text-muted">Map images, a whole folder (like an AtaraxianBear pack), or a Dungeondraft .dd2vtt export. Inkarnate and Wonderdraft: export a PNG or JPG first.</p>
        <Link href={importHref} className={`${buttonQuiet} self-start`}>
          Choose files or a folder
        </Link>
      </section>
      <section className="flex flex-col gap-2" aria-labelledby="nm-build">
        <h3 id="nm-build" className="font-semibold">
          Build here
        </h3>
        <p className="text-sm text-muted">Start from a template, then paint rooms, add doors, props and secrets. Hexes to start; squares when Dwarven Forge pieces fit.</p>
        <ul className="grid grid-cols-2 gap-2">
          {TEMPLATES.map((t) => (
            <li key={t.key}>
              <Link href={`${buildHref}?t=${t.key}`} className="flex flex-col overflow-hidden rounded-md border border-border bg-surface hover:border-accent focus-visible:outline-2 focus-visible:outline-accent">
                <TemplatePreview template={t.key} />
                <span className="px-2 pt-1.5 text-sm font-semibold">{t.label}</span>
                <span className="px-2 pb-2 text-xs text-muted">{t.hint}</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
      <section className="flex flex-col gap-2" aria-labelledby="nm-ai">
        <h3 id="nm-ai" className="font-semibold">
          AI picture
        </h3>
        <p className="text-sm text-muted">Describe the place. The picture is saved to Assets and opens as a battle map; line up the grid there.</p>
        <textarea className={textarea} rows={2} maxLength={240} aria-label="Describe the map" placeholder="A flooded temple courtyard with broken pillars" value={subject} onChange={(e) => setSubject(e.target.value)} disabled={!ready?.ready || busy} />
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" className={button} onClick={paint} disabled={!ready?.ready || busy || subject.trim().length < 2}>
            {busy ? "Painting… (about 10 s)" : "Make the picture"}
          </button>
          <span className="text-xs text-muted" role="status">
            {ready === null ? "Checking…" : ready.ready ? `${ready.left} left today` : ready.why}
          </span>
        </div>
        {error && <p className="text-sm text-bad">{error}</p>}
      </section>
    </div>
  );
}

/** A small live drawing of a template, so the choice shows what you'll get. */
function TemplatePreview({ template }: { template: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const doc = useMemo(() => fromTemplate(template as never, 7), [template]);
  const px = 9;
  const s = imageSize(doc, px);
  useEffect(() => {
    const c = ref.current?.getContext("2d");
    if (c) renderBuild(c, doc, { px });
  }, [doc]);
  return <canvas ref={ref} width={s.width} height={s.height} aria-hidden="true" className="h-24 w-full bg-[#2c2a27] object-cover" />;
}
