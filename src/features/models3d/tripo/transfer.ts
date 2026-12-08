import "server-only";
import http2 from "node:http2";
import { readCapped } from "@/lib/read-capped";
import { allowInsecureTripo } from "./config";
import { storageReason } from "./parse";

// Moving bytes to and from Tripo's storage. Tripo's own guide (Dec 2026) says its storage can
// refuse a plain HTTP/1.1 client with 403 and take the same signed URL over HTTP/2, so a
// refused transfer is tried once more over HTTP/2. Signed URLs and headers are never logged.

type Result = { ok: true; body: Buffer } | { ok: false; status: number; why: string; tooBig?: boolean };

/** One transfer over HTTP/2. Exported for tests. */
export function h2(url: URL, method: "GET" | "PUT", headers: Record<string, string>, body: Buffer | null, max: number, timeoutMs = 45_000): Promise<Result> {
  return new Promise((resolve) => {
    const session = http2.connect(url.origin);
    let req: http2.ClientHttp2Stream | null = null;
    let settled = false;
    // Settles once, and always tears the stream and connection down (a stalled one too).
    const done = (r: Result) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (req && !req.closed) req.close(http2.constants.NGHTTP2_CANCEL);
      session.destroy();
      resolve(r);
    };
    const timer = setTimeout(() => done({ ok: false, status: 0, why: "timed out" }), timeoutMs);
    session.on("error", (e) => done({ ok: false, status: 0, why: e.message }));
    req = session.request({ ":method": method, ":path": url.pathname + url.search, ...headers, ...(body ? { "content-length": String(body.length) } : {}) });
    let status = 0;
    let expected: number | null = null;
    const parts: Buffer[] = [];
    let size = 0;
    req.on("response", (h) => {
      status = Number(h[":status"]) || 0;
      const len = Number(h["content-length"]);
      expected = Number.isFinite(len) && len >= 0 ? len : null;
    });
    req.on("data", (c: Buffer) => {
      size += c.length;
      if (size > max) return done({ ok: false, status, why: "too big", tooBig: true });
      parts.push(c);
    });
    req.on("end", () => {
      const all = Buffer.concat(parts);
      // A stream reset or a short body means the transfer broke off: never save partial bytes.
      const broken = (req?.rstCode ?? 0) !== http2.constants.NGHTTP2_NO_ERROR || (expected != null && all.length !== expected);
      if (status >= 200 && status < 300 && !broken) return done({ ok: true, body: all });
      done({ ok: false, status, why: broken ? "the transfer broke off" : storageReason(all.toString("utf8", 0, 4000)) });
    });
    req.on("error", (e) => done({ ok: false, status, why: e.message }));
    req.end(body ?? undefined);
  });
}

async function viaFetch(url: URL, method: "GET" | "PUT", headers: Record<string, string>, body: Buffer | null, max: number): Promise<Result> {
  try {
    const res = await fetch(url, { method, headers, body: body ? new Uint8Array(body) : undefined, redirect: method === "PUT" ? "error" : "follow", signal: AbortSignal.timeout(45_000) });
    if (!res.ok) return { ok: false, status: res.status, why: storageReason((await res.text().catch(() => "")).slice(0, 4000)) };
    const bytes = await readCapped(res, max);
    return bytes ? { ok: true, body: bytes } : { ok: false, status: res.status, why: "too big", tooBig: true };
  } catch (e) {
    return { ok: false, status: 0, why: e instanceof Error ? e.message : "network error" };
  }
}

async function transfer(raw: string, method: "GET" | "PUT", headers: Record<string, string>, body: Buffer | null, max: number, what: string): Promise<Result> {
  const url = new URL(raw);
  if (url.protocol !== "https:" && !allowInsecureTripo()) return { ok: false, status: 0, why: "not an https link" };
  const first = await viaFetch(url, method, headers, body, max);
  if (first.ok || first.tooBig || url.protocol !== "https:" || ![400, 403].includes(first.status)) {
    if (!first.ok) console.warn(`[tripo] ${what} -> ${first.status || "error"} on ${url.host}: ${first.why || "(no reason)"}`);
    return first;
  }
  const second = await h2(url, method, headers, body, max);
  console.warn(`[tripo] ${what} -> ${first.status} on ${url.host}: ${first.why || "(no reason)"}; over HTTP/2 -> ${second.ok ? "ok" : `${second.status || "error"}: ${second.why}`} (headers sent: ${Object.keys(headers).join(", ")})`);
  return second.ok ? second : { ...first, why: first.why || second.why };
}

/** PUTs the picture to Tripo's upload slot. */
export const putToTripo = (url: string, headers: Record<string, string>, body: Buffer) => transfer(url, "PUT", headers, body, 1024 * 1024, "picture upload");

/** Downloads a Tripo file (model or render) up to `max` bytes. */
export const getFromTripo = (url: string, max: number) => transfer(url, "GET", {}, null, max, "download");
