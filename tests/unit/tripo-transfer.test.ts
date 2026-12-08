// @vitest-environment node
import http2 from "node:http2";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const { h2 } = await import("@/features/models3d/tripo/transfer");

// A local HTTP/2 (cleartext) server: a whole file, a file cut short, and one that never answers.
let server: http2.Http2Server;
let base = "";
const open = new Set<http2.ServerHttp2Stream>();
beforeAll(async () => {
  server = http2.createServer();
  server.on("stream", (stream, headers) => {
    open.add(stream);
    stream.on("error", () => {});
    stream.on("close", () => open.delete(stream));
    const path = headers[":path"];
    if (path === "/whole") {
      stream.respond({ ":status": 200, "content-length": "10" });
      stream.end(Buffer.alloc(10, 1));
    } else if (path === "/cut") {
      stream.respond({ ":status": 200, "content-length": "100" });
      stream.write(Buffer.alloc(10, 1));
      setTimeout(() => stream.close(http2.constants.NGHTTP2_INTERNAL_ERROR), 20);
    } else if (path === "/short") {
      stream.respond({ ":status": 200, "content-length": "100" });
      stream.end(Buffer.alloc(10, 1));
    }
    // "/stall": never answers.
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(() => server.close());

describe("HTTP/2 transfer", () => {
  it("returns a whole file", async () => {
    const r = await h2(new URL(`${base}/whole`), "GET", {}, null, 1000);
    expect(r.ok && r.body.length).toBe(10);
  });
  it("never returns bytes from a stream that was reset partway", async () => {
    const r = await h2(new URL(`${base}/cut`), "GET", {}, null, 1000);
    expect(r.ok).toBe(false);
  });
  it("never returns a body shorter than its Content-Length", async () => {
    const r = await h2(new URL(`${base}/short`), "GET", {}, null, 1000);
    expect(r.ok).toBe(false);
  });
  it("gives up on a stalled server and closes the stream", async () => {
    const r = await h2(new URL(`${base}/stall`), "GET", {}, null, 1000, 200);
    expect(r).toMatchObject({ ok: false, why: "timed out" });
    await vi.waitFor(() => expect(open.size).toBe(0), { timeout: 2000 });
  });
});
