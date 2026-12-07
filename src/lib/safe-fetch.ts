import "server-only";
import { lookup } from "node:dns/promises";
import { isPublicAddress } from "./public-address";

/**
 * Fetches a link someone pasted, from the server, without letting it reach this server's own
 * network: https only, every host (and every redirect hop) must resolve to public addresses.
 */
export async function fetchPublic(url: string, init: { timeoutMs: number; maxRedirects?: number }): Promise<Response> {
  const signal = AbortSignal.timeout(init.timeoutMs);
  let current = new URL(url);
  for (let hop = 0; hop <= (init.maxRedirects ?? 3); hop++) {
    await assertPublic(current);
    const res = await fetch(current, { signal, redirect: "manual" });
    if (res.status < 300 || res.status >= 400) return res;
    const next = res.headers.get("location");
    if (!next) return res;
    current = new URL(next, current);
  }
  throw new Error("Too many redirects");
}

async function assertPublic(url: URL) {
  if (url.protocol !== "https:") throw new Error("Only https links");
  const host = url.hostname.replace(/^\[|\]$/g, "");
  const addrs = await lookup(host, { all: true, verbatim: true });
  if (!addrs.length || !addrs.every((a) => isPublicAddress(a.address))) throw new Error("Not a public address");
}

