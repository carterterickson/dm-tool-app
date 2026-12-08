"use client";

import { createElement, useEffect, useState } from "react";

const MESHOPT_DECODER = "/model-viewer/meshopt_decoder.js";

/**
 * A 3D model you can turn with a finger or a mouse (Google's <model-viewer>, loaded only on
 * pages that show one). `turntable` spins it slowly on its own, for the TV.
 */
export function ModelStage({ src, poster, alt, turntable = false, className = "" }: { src: string; poster?: string | null; alt: string; turntable?: boolean; className?: string }) {
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let live = true;
    import("@google/model-viewer").then(
      (mv) => {
        // Tripo's .glb files use meshopt compression; without a decoder the viewer shows nothing.
        // The decoder is served from this app (public/model-viewer), not a CDN.
        mv.ModelViewerElement.meshoptDecoderLocation = MESHOPT_DECODER;
        if (live) setReady(true);
      },
      () => live && setFailed(true),
    );
    return () => {
      live = false;
    };
  }, []);
  if (failed) return <p className={`flex items-center justify-center text-sm text-muted ${className}`}>The 3D viewer didn’t load. Try reloading the page.</p>;
  if (!ready) {
    return (
      <div className={`flex items-center justify-center ${className}`} aria-busy="true">
        {poster ? (
          // eslint-disable-next-line @next/next/no-img-element -- signed URL
          <img src={poster} alt={alt} className="max-h-full max-w-full object-contain" />
        ) : (
          <span className="text-sm text-muted">Loading the 3D model…</span>
        )}
      </div>
    );
  }
  return createElement("model-viewer", {
    src,
    poster: poster ?? undefined,
    alt,
    "camera-controls": "",
    "touch-action": "pan-y",
    "shadow-intensity": "1",
    exposure: "1",
    "interaction-prompt": turntable ? "none" : "auto",
    ...(turntable ? { "auto-rotate": "", "auto-rotate-delay": "0", "rotation-per-second": "20deg" } : {}),
    class: className,
    style: { background: "transparent", "--poster-color": "transparent" },
  });
}
