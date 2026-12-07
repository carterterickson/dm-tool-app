"use client";

import { useEffect, useRef, useState } from "react";

/**
 * The lore page banner when it has a picture. The banner keeps its wide, short frame: some crop is part
 * of the look (Carter, Dec 7), just not a third off the top and bottom. A wide scene (painted 3:1) is
 * centred, so a laptop banner trims about a seventh off each edge. Portraits sit a little high, so faces
 * stay in view.
 */
export function BannerFigure({ src, alt, heightClass }: { src: string; alt: string; heightClass: string }) {
  const img = useRef<HTMLImageElement>(null);
  const [ratio, setRatio] = useState<number | null>(null);
  const measure = (i: HTMLImageElement | null) => {
    if (i?.complete && i.naturalWidth && i.naturalHeight) setRatio(i.naturalWidth / i.naturalHeight);
  };
  // A cached picture can finish loading before React hydrates, so onLoad alone can miss it.
  useEffect(() => measure(img.current), [src]);
  const wide = ratio !== null && ratio >= 1.7;
  return (
    <figure className={`relative overflow-hidden rounded-xl border border-border ${heightClass}`}>
      {/* eslint-disable-next-line @next/next/no-img-element -- signed Storage link */}
      <img ref={img} src={src} alt={alt} onLoad={(e) => measure(e.currentTarget)} className={`size-full object-cover ${wide ? "object-center" : "object-[center_25%]"}`} />
      {/* The art fades into the page under the name card; a wide scene keeps more of its ground in view. */}
      <span aria-hidden="true" className={`hero-fade pointer-events-none absolute inset-x-0 bottom-0 ${wide ? "h-1/3" : "h-1/2"}`} />
    </figure>
  );
}
