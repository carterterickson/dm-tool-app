"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Dialog } from "@/components/ui/dialog";
import { button, buttonQuiet } from "@/components/ui/styles";
import { bringInRapidPicture, rapidPictures, switchEntityPicture } from "./picture-actions";
import type { EntryPicture, TripoAccount, TripoTry } from "./tripo/data";
import type { RapidPicture } from "./tripo/rapid-pictures";
import { TripoConnect, TryRow, useTripoPoll, isActive } from "./tripo-ui";

/**
 * Pictures on an entry (Carter's pick, Dec 9: "Both, like the 3D log"). One button by the title
 * opens: ask for a picture, bring one in from Rapid Assets, switch between the entry's pictures,
 * and this entry's picture log. The full log lives on Assets → AI pictures.
 */
export function EntryPictures({ worldId, entityId, name, account, pictures, tries }: { worldId: string; entityId: string; name: string; account: TripoAccount; pictures: EntryPicture[]; tries: TripoTry[] }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const pollError = useTripoPoll(worldId, tries.some((t) => isActive(t.status)));
  const others = pictures.filter((p) => !p.current);
  const use = (assetId: string) =>
    start(async () => {
      setError("");
      try {
        await switchEntityPicture({ entityId, assetId });
        router.refresh();
      } catch (e) {
        setError(e instanceof Error ? e.message : "Couldn't switch the picture.");
      }
    });
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={`${buttonQuiet} min-h-9 shadow-sm`}>
        Pictures{others.length ? ` · ${others.length} more` : ""}
      </button>
      <Dialog open={open} onClose={() => setOpen(false)} title={`Pictures of ${name}`}>
        <div className="flex w-full min-w-0 flex-col gap-5">
          <div className="flex flex-wrap items-center gap-2">
            <Link href={`/w/${worldId}/assets/models/new?entity=${entityId}&medium=picture`} className={button} onClick={() => setOpen(false)}>
              Ask for a picture
            </Link>
            <Link href={`/w/${worldId}/assets/pictures`} className={buttonQuiet} onClick={() => setOpen(false)}>
              All AI pictures
            </Link>
          </div>

          {pictures.length > 0 && (
            <section aria-label="This entry's pictures" className="flex flex-col gap-2">
              <h3 className="text-sm font-semibold">This entry’s pictures</h3>
              <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                {pictures.map((p) => (
                  <li key={p.assetId} className="flex flex-col gap-1">
                    {/* eslint-disable-next-line @next/next/no-img-element -- signed URL */}
                    <img src={p.url} alt={p.name} className={`aspect-[3/4] w-full rounded-md border object-cover ${p.current ? "border-accent ring-2 ring-accent" : "border-border"}`} />
                    {p.current ? (
                      <span className="text-center text-xs font-semibold text-accent">In use</span>
                    ) : (
                      <button type="button" disabled={pending} onClick={() => use(p.assetId)} className="min-h-9 rounded-md border border-border text-xs hover:bg-surface-2">
                        Use this one
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          )}

          <RapidLibrary worldId={worldId} entityId={entityId} account={account} onDone={() => router.refresh()} />

          {tries.length > 0 && (
            <section aria-label="Picture log" className="flex flex-col gap-2">
              <h3 className="text-sm font-semibold">Picture log</h3>
              <ol className="flex flex-col overflow-hidden rounded-lg border border-border bg-surface">
                {tries.map((t) => (
                  <TryRow key={t.id} t={t} />
                ))}
              </ol>
            </section>
          )}
          {(error || pollError) && (
            <p role="alert" className="text-sm text-bad">
              {error || pollError}
            </p>
          )}
        </div>
      </Dialog>
    </>
  );
}

/** Pictures already made on rapidassets.ai, one click to bring in (to the entry when given). */
export function RapidLibrary({ worldId, entityId, account, onDone }: { worldId: string; entityId?: string; account: TripoAccount; onDone: () => void }) {
  const [list, setList] = useState<RapidPicture[] | null>(null);
  const [error, setError] = useState("");
  const [done, setDone] = useState("");
  const [busy, setBusy] = useState("");
  const [loading, start] = useTransition();
  if (!account.ready) return null;
  const load = () =>
    start(async () => {
      setError("");
      const r = await rapidPictures();
      if (!r.ok) return setError(r.error);
      setList(r.pictures);
    });
  const bring = async (p: RapidPicture) => {
    setBusy(p.jobId);
    setError("");
    setDone("");
    const r = await bringInRapidPicture({ worldId, entityId, jobId: p.jobId, prompt: p.prompt });
    setBusy("");
    if (!r.ok) return setError(r.error);
    setDone(r.placed === "portrait" ? "Brought in. It’s the entry’s picture now." : r.placed === "option" ? "Brought in. It’s waiting under This entry’s pictures." : "Brought in to Assets.");
    onDone();
  };
  return (
    <section aria-label="From Rapid Assets" className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-semibold">From Rapid Assets</h3>
        {account.rapid.connected ? (
          <button type="button" className={buttonQuiet} disabled={loading} onClick={load}>
            {loading ? "Loading…" : list ? "Refresh" : "Show my Rapid Assets pictures"}
          </button>
        ) : (
          <TripoConnect account={account} service="rapid" compact />
        )}
      </div>
      {list && !list.length && <p className="text-sm text-muted">No pictures in your Rapid Assets projects yet.</p>}
      {list && list.length > 0 && (
        <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4">
          {list.map((p) => (
            <li key={p.jobId} className="flex flex-col gap-1">
              {p.url ? (
                // eslint-disable-next-line @next/next/no-img-element -- Rapid's own short-lived link
                <img src={p.url} alt={p.prompt || "Rapid Assets picture"} className="aspect-[3/4] w-full rounded-md border border-border bg-surface-2 object-cover" />
              ) : (
                <span className="flex aspect-[3/4] items-center justify-center rounded-md border border-border bg-surface-2 text-xs text-muted">No preview</span>
              )}
              <button type="button" disabled={!!busy} onClick={() => bring(p)} className="min-h-9 rounded-md border border-border text-xs hover:bg-surface-2" title={p.prompt}>
                {busy === p.jobId ? "Bringing in…" : entityId ? "Use for this entry" : "Bring in"}
              </button>
            </li>
          ))}
        </ul>
      )}
      {done && (
        <p role="status" className="text-sm text-good">
          {done}
        </p>
      )}
      {error && (
        <p role="alert" className="text-sm text-bad">
          {error}
        </p>
      )}
    </section>
  );
}
