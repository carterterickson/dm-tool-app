"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { button, buttonQuiet, input, label } from "@/components/ui/styles";
import { setPortrait } from "@/features/assets/actions";
import { liveAssetsApi } from "@/features/assets/live-api";
import { PICTURE_SHAPES, type PictureShape } from "./config";
import { makePicture } from "./picture-ai";

const chip = buttonQuiet.replace("px-4", "px-3");

/** Portrait, Full body or Wide scene: three choices, so chips (Carter's rule: chips only for 2-3 options). */
export function ShapePicker({ value, onChange }: { value: PictureShape; onChange: (s: PictureShape) => void }) {
  return (
    <div role="group" aria-label="Picture shape" className="flex flex-wrap gap-2">
      {(Object.keys(PICTURE_SHAPES) as PictureShape[]).map((k) => (
        <button key={k} type="button" aria-pressed={value === k} onClick={() => onChange(k)} className={`${chip} ${value === k ? "!border-accent !bg-accent-soft" : ""}`}>
          {PICTURE_SHAPES[k]}
        </button>
      ))}
    </div>
  );
}

/** A data URL as a blob; for a wide scene, the middle 16:9 band, so it fills a banner. */
async function toFile(dataUrl: string, shape: PictureShape, name: string): Promise<File> {
  const blob = await (await fetch(dataUrl)).blob();
  if (shape !== "scene") return new File([blob], `${name}.jpg`, { type: "image/jpeg" });
  const img = await createImageBitmap(blob);
  const w = img.width;
  const h = Math.round((w * 9) / 16);
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  canvas.getContext("2d")!.drawImage(img, 0, Math.round((img.height - h) / 2), w, h, 0, 0, w, h);
  const out = await new Promise<Blob>((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error("canvas"))), "image/jpeg", 0.9));
  return new File([out], `${name}.jpg`, { type: "image/jpeg" });
}

/** "Make a picture" on a lore page: describe it, pick a shape, see it, then use it as the page's banner. */
export function LoreAiPicture({ worldId, entityId, name, defaultSubject, defaultShape, hasPicture }: { worldId: string; entityId: string; name: string; defaultSubject: string; defaultShape: PictureShape; hasPicture: boolean }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const router = useRouter();
  const [subject, setSubject] = useState(defaultSubject);
  const [shape, setShape] = useState<PictureShape>(defaultShape);
  const [made, setMade] = useState<{ url: string; shape: PictureShape } | null>(null);
  const [left, setLeft] = useState<number | null>(null);
  const [busy, setBusy] = useState<"" | "make" | "save">("");
  const [msg, setMsg] = useState("");
  const make = async () => {
    setBusy("make");
    setMsg("");
    const r = await makePicture(subject, shape);
    if (r.ok) {
      setMade({ url: r.dataUrl, shape });
      setLeft(r.left);
    } else setMsg(r.error);
    setBusy("");
  };
  const use = async () => {
    if (!made) return;
    setBusy("save");
    setMsg("");
    try {
      const file = await toFile(made.url, made.shape, `${name} (AI)`.replace(/[^\w ()-]+/g, "").slice(0, 80));
      const row = await liveAssetsApi.upload({ worldId, file, asMap: false });
      await setPortrait({ assetId: row.id, entityId });
      dialog.current?.close();
      setMade(null);
      router.refresh();
    } catch {
      setMsg("Couldn't save the picture. Try again.");
    }
    setBusy("");
  };
  return (
    <>
      <button type="button" onClick={() => dialog.current?.showModal()} className={`${buttonQuiet} min-h-9 gap-1.5 shadow-sm`}>
        <span aria-hidden="true">✦</span> {hasPicture ? "New AI picture" : "Make a picture"}
      </button>
      <dialog ref={dialog} aria-labelledby={`ai-pic-${entityId}`} className="m-auto w-[min(36rem,calc(100vw-2rem))] rounded-xl border border-border bg-surface p-0 text-text shadow-xl backdrop:bg-black/50">
        <div className="flex flex-col gap-4 p-4 sm:p-5">
          <h2 id={`ai-pic-${entityId}`} className="text-lg font-semibold">
            Make a picture of {name}
          </h2>
          <label className={label}>
            Describe it
            <input type="text" value={subject} onChange={(e) => setSubject(e.target.value)} maxLength={300} className={input} />
          </label>
          <div className="flex flex-col gap-1 text-sm font-medium">
            Shape
            <ShapePicker value={shape} onChange={setShape} />
          </div>
          {made && (
            // eslint-disable-next-line @next/next/no-img-element -- a fresh data URL from the picture model
            <img src={made.url} alt={`AI picture of ${name}`} className={`w-full rounded-lg border border-border object-cover ${made.shape === "scene" ? "aspect-video" : "aspect-square"}`} />
          )}
          {msg && <p role="alert" className="text-sm text-bad">{msg}</p>}
          <div className="flex flex-wrap items-center gap-2">
            {made ? (
              <>
                <button type="button" onClick={use} disabled={!!busy} className={button}>
                  {busy === "save" ? "Saving…" : "Use as banner"}
                </button>
                <button type="button" onClick={make} disabled={!!busy || subject.trim().length < 2} className={buttonQuiet}>
                  {busy === "make" ? "Painting…" : "Try again"}
                </button>
              </>
            ) : (
              <button type="button" onClick={make} disabled={!!busy || subject.trim().length < 2} className={button}>
                {busy === "make" ? "Painting… about 10 seconds" : "Make a picture"}
              </button>
            )}
            <button type="button" onClick={() => dialog.current?.close()} className={buttonQuiet}>
              Cancel
            </button>
            {left !== null && <span className="text-xs text-muted">{left} left today · free</span>}
          </div>
          <p className="text-xs text-muted">Made by Cloudflare&apos;s FLUX model. Only the words above are sent. It is saved to Assets and linked to this page.</p>
        </div>
      </dialog>
    </>
  );
}
