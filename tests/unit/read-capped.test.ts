import { describe, expect, it } from "vitest";
import { readCapped } from "@/lib/read-capped";

const stream = (chunks: number[], onCancel: () => void) =>
  new Response(
    new ReadableStream<Uint8Array>({
      pull(c) {
        const n = chunks.shift();
        if (n === undefined) c.close();
        else c.enqueue(new Uint8Array(n));
      },
      cancel: onCancel,
    }),
  );

describe("readCapped", () => {
  it("returns the body when it fits", async () => {
    const b = await readCapped(stream([10, 20], () => {}), 100);
    expect(b?.length).toBe(30);
  });
  it("stops and cancels once the body passes the cap, with no Content-Length", async () => {
    let cancelled = false;
    const b = await readCapped(stream([60, 60, 60, 60], () => (cancelled = true)), 100);
    expect(b).toBeNull();
    expect(cancelled).toBe(true);
  });
});
