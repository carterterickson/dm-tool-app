"use client";

// Browser-side image conversion (T-09.01.02): WebP, capped size, and a thumbnail.
// Keeps uploads small so the 1 GB Supabase Free storage lasts.

import { fitWithin, MAX_EDGE } from "./files";

export type Converted = { blob: Blob; width: number; height: number; thumb: Blob };

async function encode(bitmap: ImageBitmap, max: number, quality: number): Promise<{ blob: Blob; width: number; height: number }> {
  const { width, height } = fitWithin(bitmap.width, bitmap.height, max);
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d")!;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(bitmap, 0, 0, width, height);
  const blob = await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("This browser could not convert the image"))), "image/webp", quality),
  );
  return { blob, width, height };
}

/** Converts any browser-readable image to WebP. SVG and GIF are kept as they are. */
export async function convertImage(file: File, asMap: boolean): Promise<Converted | null> {
  if (file.type === "image/svg+xml" || file.type === "image/gif") return null;
  const bitmap = await createImageBitmap(file);
  try {
    const main = await encode(bitmap, asMap ? MAX_EDGE.map : MAX_EDGE.image, asMap ? 0.86 : 0.82);
    const thumb = await encode(bitmap, MAX_EDGE.thumb, 0.75);
    return { ...main, thumb: thumb.blob };
  } finally {
    bitmap.close();
  }
}

/** Pixel size of an image file the browser can show (used for SVG/GIF). */
export function imageSize(file: Blob): Promise<{ width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      resolve({ width: img.naturalWidth || 1000, height: img.naturalHeight || 1000 });
      URL.revokeObjectURL(url);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Could not read the image"));
    };
    img.src = url;
  });
}
