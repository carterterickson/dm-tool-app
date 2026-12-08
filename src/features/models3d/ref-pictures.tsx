"use client";

import { useEffect, useId, useState } from "react";
import { browserClient } from "@/lib/supabase/browser";
import { convertImage } from "@/features/assets/convert";
import { MAX_REF_PICS, type Field } from "./catalog";

const lines = (v: string) => v.split("\n").map((l) => l.trim()).filter(Boolean);

/**
 * Reference pictures for a 3D request (Carter's #342 note). "Add pictures" opens the phone's
 * photo library, camera or files, or a file picker on a laptop. Each picture is shrunk to a
 * WebP and stored in the world's refs/ folder; the answer keeps the storage paths.
 */
export function RefPictures({ field, value, onChange, worldId }: { field: Field; value: string; onChange: (v: string) => void; worldId: string }) {
  const id = useId();
  const paths = lines(value);
  const [urls, setUrls] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");

  const missing = paths.filter((p) => !urls[p]).join("|");
  useEffect(() => {
    if (!missing) return;
    let live = true;
    browserClient()
      .storage.from("assets")
      .createSignedUrls(missing.split("|"), 3600)
      .then(({ data }) => {
        if (!live) return;
        setUrls((u) => ({ ...u, ...Object.fromEntries((data ?? []).flatMap((s) => (s.path && s.signedUrl ? [[s.path, s.signedUrl]] : []))) }));
      });
    return () => {
      live = false;
    };
  }, [missing]);

  const add = async (files: FileList | null) => {
    if (!files?.length) return;
    setError("");
    const room = MAX_REF_PICS - paths.length;
    const list = [...files].filter((f) => f.type.startsWith("image/")).slice(0, room);
    if (!list.length) return setError(room ? "Choose a picture file." : `Up to ${MAX_REF_PICS} pictures.`);
    const added: string[] = [];
    const shown: Record<string, string> = {};
    for (const [i, f] of list.entries()) {
      setBusy(`Adding ${i + 1} of ${list.length}…`);
      try {
        const c = await convertImage(f, false);
        const blob = c?.blob ?? f;
        const ext = c ? "webp" : f.type === "image/png" ? "png" : "jpg";
        const path = `${worldId}/refs/${crypto.randomUUID()}.${ext}`;
        const up = await browserClient().storage.from("assets").upload(path, blob, { contentType: c ? "image/webp" : f.type, upsert: false });
        if (up.error) throw new Error(up.error.message);
        added.push(path);
        shown[path] = URL.createObjectURL(blob);
      } catch (e) {
        setError(e instanceof Error ? `${f.name}: ${e.message}` : `${f.name} couldn't be added.`);
      }
    }
    setBusy("");
    setUrls((u) => ({ ...u, ...shown }));
    if (added.length) onChange([...paths, ...added].join("\n"));
  };

  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-1 text-sm font-medium">{field.label}</legend>
      {paths.length > 0 && (
        <ul className="grid grid-cols-3 gap-2 sm:grid-cols-6">
          {paths.map((p, i) => (
            <li key={p} className="relative">
              {urls[p] ? (
                // eslint-disable-next-line @next/next/no-img-element -- signed or local URL
                <img src={urls[p]} alt={`Reference ${i + 1}`} className="aspect-square w-full rounded-md border border-border object-cover" />
              ) : (
                <div className="aspect-square w-full rounded-md bg-surface-2" aria-label={`Reference ${i + 1}`} />
              )}
              <button
                type="button"
                aria-label={`Remove reference ${i + 1}`}
                onClick={() => onChange(paths.filter((x) => x !== p).join("\n"))}
                className="absolute top-1 right-1 flex size-8 items-center justify-center rounded-full bg-black/60 text-sm text-white"
              >
                ✕
              </button>
            </li>
          ))}
        </ul>
      )}
      {paths.length < MAX_REF_PICS && (
        <label htmlFor={id} className="inline-flex min-h-11 cursor-pointer items-center gap-2 self-start rounded-md border border-border bg-surface px-4 text-sm font-semibold hover:bg-surface-2 sm:min-h-9">
          <span aria-hidden="true">＋</span> Add pictures
          <input id={id} type="file" accept="image/*" multiple className="sr-only" disabled={!!busy} onChange={(e) => (add(e.target.files), (e.target.value = ""))} />
        </label>
      )}
      <p className="text-xs text-muted">{busy || field.hint}</p>
      {error && (
        <p role="alert" className="text-sm text-bad">
          {error}
        </p>
      )}
    </fieldset>
  );
}
