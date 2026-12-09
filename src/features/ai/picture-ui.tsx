"use client";

import { useEffect, useRef, useState } from "react";
import { QuillIcon } from "@/features/create/rollers";
import { useRouter } from "next/navigation";
import { button, buttonQuiet, input, label } from "@/components/ui/styles";
import { deleteAsset, setPortrait, updateAsset } from "@/features/assets/actions";
import { liveAssetsApi } from "@/features/assets/live-api";
import { PICTURE_SHAPES, type PictureShape } from "./config";
import { makePicture, recentAiPictures } from "./picture-ai";
import { useCloseWhenHidden } from "@/lib/close-when-hidden";

const chip = buttonQuiet.replace("px-4", "px-3");

/** Portrait, Full body or Wide scene: three choices, so chips (Carter's rule: chips only for 2-3 options). Battle maps are made from Maps, not here. */
export function ShapePicker({ value, onChange }: { value: PictureShape; onChange: (s: PictureShape) => void }) {
  return (
    <div role="group" aria-label="Picture shape" className="flex flex-wrap gap-2">
      {(Object.keys(PICTURE_SHAPES) as PictureShape[]).filter((k) => k !== "map").map((k) => (
        <button key={k} type="button" aria-pressed={value === k} onClick={() => onChange(k)} className={`${chip} ${value === k ? "!border-accent !bg-accent-soft" : ""}`}>
          {PICTURE_SHAPES[k]}
        </button>
      ))}
    </div>
  );
}

/**
 * A data URL as a file. A wide scene painted as a square (the older FLUX.1 model) becomes its middle
 * 16:9 band so it fills a banner; one painted wide already (FLUX.2, 3:1) is kept whole.
 */
async function toFile(dataUrl: string, shape: PictureShape, name: string): Promise<File> {
  const blob = await (await fetch(dataUrl)).blob();
  const type = blob.type || "image/jpeg";
  const ext = type === "image/png" ? "png" : type === "image/webp" ? "webp" : "jpg";
  if (shape !== "scene") return new File([blob], `${name}.${ext}`, { type });
  const img = await createImageBitmap(blob);
  if (img.width / img.height >= 16 / 9 - 0.01) return new File([blob], `${name}.${ext}`, { type });
  const w = img.width;
  const h = Math.round((w * 9) / 16);
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  canvas.getContext("2d")!.drawImage(img, 0, Math.round((img.height - h) / 2), w, h, 0, 0, w, h);
  const out = await new Promise<Blob>((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error("canvas"))), "image/jpeg", 0.9));
  return new File([out], `${name}.jpg`, { type: "image/jpeg" });
}

export type Earlier = { id: string; name: string; url: string; shape: PictureShape };

/** "Made earlier": your last AI pictures (saved to Assets as soon as they're made), one click to use again. */
export function EarlierPictures({ list, onPick, selected }: { list: Earlier[]; onPick: (p: Earlier) => void; selected?: string | null }) {
  if (!list.length) return null;
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-xs font-medium text-muted">Made earlier (saved in Assets)</span>
      <ul aria-label="AI pictures made earlier" className="grid grid-cols-4 gap-2 sm:grid-cols-6">
        {list.map((p) => (
          <li key={p.id}>
            <button type="button" onClick={() => onPick(p)} aria-pressed={selected === p.id} title={p.name} aria-label={`Use ${p.name}`} className={`block w-full overflow-hidden rounded-md border hover:border-accent ${selected === p.id ? "border-accent ring-2 ring-accent" : "border-border"}`}>
              {/* eslint-disable-next-line @next/next/no-img-element -- a signed Storage link or a fresh data URL */}
              <img src={p.url} alt="" className="aspect-square w-full object-cover" />
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

/**
 * "Make a picture" on a lore page: describe it, pick a shape, see it, then use it as the page's banner.
 * When no new picture can be made (`canMake` false: daily limit, AI off), it still offers the saved ones.
 */
export function LoreAiPicture({ worldId, entityId, name, defaultSubject, defaultShape, hasPicture, canMake = true, why = "" }: { worldId: string; entityId: string; name: string; defaultSubject: string; defaultShape: PictureShape; hasPicture: boolean; canMake?: boolean; why?: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useCloseWhenHidden(dialog);
  const router = useRouter();
  const [subject, setSubject] = useState(defaultSubject);
  const [shape, setShape] = useState<PictureShape>(defaultShape);
  const [made, setMade] = useState<{ url: string; shape: PictureShape; assetId: string | null; fresh: boolean; wide?: boolean; painted?: string } | null>(null);
  const [earlier, setEarlier] = useState<Earlier[]>([]);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    let live = true;
    recentAiPictures(worldId, 6).then((l) => live && setEarlier(l));
    return () => {
      live = false;
    };
  }, [open, worldId]);
  const [left, setLeft] = useState<number | null>(null);
  const [busy, setBusy] = useState<"" | "make" | "save">("");
  const [msg, setMsg] = useState("");
  const make = async () => {
    setBusy("make");
    setMsg("");
    const r = await makePicture(subject, shape, worldId, entityId);
    if (r.ok) {
      setMade({ url: r.dataUrl, shape, assetId: r.assetId, fresh: true, painted: r.painted !== subject.trim() ? r.painted : undefined, wide: !!r.width && !!r.height && r.width / r.height >= 16 / 9 - 0.01 });
      setLeft(r.left);
      if (r.assetId) setEarlier((l) => [{ id: r.assetId!, name: subject, url: r.dataUrl, shape }, ...l].slice(0, 6));
      else setMsg("Made, but it couldn't be saved to Assets. Use it now or it's lost on refresh.");
    } else setMsg(r.error);
    setBusy("");
  };
  const use = async () => {
    if (!made) return;
    setBusy("save");
    setMsg("");
    try {
      let assetId = made.assetId;
      // A square scene becomes its middle 16:9 band (what the preview shows), so the banner frames it the same way.
      // A scene painted wide is already saved whole, so it's used as is.
      if (!assetId || (made.shape === "scene" && !made.wide)) {
        const file = await toFile(made.url, made.shape, `${name} (AI)`.replace(/[^\w ()-]+/g, "").slice(0, 80));
        const original = made.fresh ? made.assetId : null;
        assetId = (await liveAssetsApi.upload({ worldId, file, asMap: false })).id;
        await updateAsset(assetId, { name: `${name} (AI)`.slice(0, 200), tags: ["ai", made.shape === "scene" ? "scene" : made.shape === "body" ? "full body" : "portrait"] });
        // The uncropped copy saved a moment ago is replaced by the cropped one; older saved pictures stay.
        if (original) await deleteAsset(original).catch(() => undefined);
      }
      await setPortrait({ assetId, entityId });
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
      <button type="button" onClick={() => {
          setOpen(true);
          dialog.current?.showModal();
        }} className={`${buttonQuiet} min-h-9 gap-1.5 shadow-sm`}>
        <QuillIcon size={14} /> {!canMake ? "AI pictures" : hasPicture ? "New AI picture" : "Make a picture"}
      </button>
      <dialog ref={dialog} onClose={() => setOpen(false)} aria-labelledby={`ai-pic-${entityId}`} className="m-auto w-[min(36rem,calc(100vw-2rem))] rounded-xl border border-border bg-surface p-0 text-text shadow-xl backdrop:bg-black/50">
        <div className="flex flex-col gap-4 p-4 sm:p-5">
          <h2 id={`ai-pic-${entityId}`} className="text-lg font-semibold">
            {canMake ? `Make a picture of ${name}` : `AI pictures for ${name}`}
          </h2>
          {canMake ? (
            <>
              <label className={label}>
                Describe it
                <input type="text" value={subject} onChange={(e) => setSubject(e.target.value)} maxLength={300} className={input} />
              </label>
              <div className="flex flex-col gap-1 text-sm font-medium">
                Shape
                <ShapePicker value={shape} onChange={setShape} />
              </div>
            </>
          ) : (
            <p className="text-sm text-muted">{why} You can still use a picture you made before.</p>
          )}
          <EarlierPictures list={earlier} selected={made?.assetId} onPick={(p) => setMade({ url: p.url, shape: p.shape, assetId: p.id, fresh: false })} />
          {made && (
            // eslint-disable-next-line @next/next/no-img-element -- a fresh data URL or a signed Storage link
            <img src={made.url} alt={`AI picture of ${name}`} onLoad={(e) => { const i = e.currentTarget; const wide = i.naturalWidth / i.naturalHeight >= 16 / 9 - 0.01; setMade((m) => (m && m.url === made.url && m.wide !== wide ? { ...m, wide } : m)); }} className={`w-full rounded-lg border border-border object-cover ${made.shape !== "scene" ? "aspect-square" : made.wide ? "" : "aspect-video"}`} />
          )}
          {made?.painted && (
            <details className="text-xs text-muted">
              <summary className="cursor-pointer">What the painter was told</summary>
              <p className="mt-1">{made.painted}</p>
            </details>
          )}
          {msg && <p role="alert" className="text-sm text-bad">{msg}</p>}
          <div className="flex flex-wrap items-center gap-2">
            {made ? (
              <>
                <button type="button" onClick={use} disabled={!!busy} className={button}>
                  {busy === "save" ? "Saving…" : "Use as banner"}
                </button>
                {canMake && (
                  <button type="button" onClick={make} disabled={!!busy || subject.trim().length < 2} className={buttonQuiet}>
                    {busy === "make" ? "Painting…" : "Make another"}
                  </button>
                )}
              </>
            ) : (
              canMake && (
              <button type="button" onClick={make} disabled={!!busy || subject.trim().length < 2} className={button}>
                {busy === "make" ? "Painting… about 10 seconds" : "Make a picture"}
              </button>
              )
            )}
            <button type="button" onClick={() => dialog.current?.close()} className={buttonQuiet}>
              Cancel
            </button>
            {left !== null && <span className="text-xs text-muted">{left} left today · free</span>}
          </div>
          {canMake && <p className="text-xs text-muted">Claude reads this entry and the places around it to describe the picture, then Cloudflare&apos;s FLUX.2 model paints it. DM-only notes are never used. Every picture is saved to Assets the moment it&apos;s made, so a refresh never loses one.</p>}
        </div>
      </dialog>
    </>
  );
}
