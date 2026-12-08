import { describe, expect, it } from "vitest";
import { find, findNumber, findString, modelIds, readRpc, taskState, toolData, errorText, fitArgs, pickProtocol, schemaSummary, storageReason, uploadHeaders } from "@/features/models3d/tripo/parse";

describe("Tripo MCP answers", () => {
  it("reads JSON and event-stream answers by id", () => {
    expect(readRpc('{"jsonrpc":"2.0","id":2,"result":{"ok":1}}', "application/json", 2)?.result).toEqual({ ok: 1 });
    const sse = 'event: message\ndata: {"jsonrpc":"2.0","method":"notifications/progress"}\n\nevent: message\ndata: {"jsonrpc":"2.0","id":3,"result":{"content":[]}}\n\n';
    expect(readRpc(sse, "text/event-stream", 3)?.result).toEqual({ content: [] });
    expect(readRpc("not json", "application/json", 1)).toBeNull();
  });

  it("takes structured content, else JSON text, else the message", () => {
    expect(toolData({ structuredContent: { task_id: "t1" } })).toEqual({ task_id: "t1" });
    expect(toolData({ content: [{ type: "text", text: '{"task":{"task_id":"t2"}}' }] })).toEqual({ task: { task_id: "t2" } });
    expect(toolData({ content: [{ type: "text", text: "Busy" }] })).toEqual({ message: "Busy" });
  });

  it("finds fields however Tripo nests them", () => {
    const task = { task: { task_id: "abc", status: "success", progress: "100", result: { model_ids: ["m1", "m2"] }, credits_consumed: 45 } };
    expect(findString(task, "task_id")).toBe("abc");
    expect(findNumber(task, "progress")).toBe(100);
    expect(findNumber(task, "consumed_credits", "credits_consumed")).toBe(45);
    expect(modelIds(task)).toEqual(["m1", "m2"]);
    expect(modelIds({ model_id: "solo" })).toEqual(["solo"]);
    expect(find({ a: [{ b: { c: 1 } }] }, "c")).toBe(1);
  });

  it("maps Tripo states, leaving unknown ones pending", () => {
    expect(taskState("success")).toBe("done");
    expect(taskState("fail")).toBe("failed");
    expect(taskState("expire")).toBe("expired");
    expect(taskState("cancel")).toBe("cancelled");
    expect(taskState("finalizing")).toBe("running");
    expect(taskState("admitting")).toBe("pending");
    expect(taskState("something_new")).toBe("pending");
  });
});

describe("errorText", () => {
  it("reads a JSON-RPC error with detail", () => {
    expect(errorText(JSON.stringify({ jsonrpc: "2.0", id: 1, error: { code: -32602, message: "Invalid params", data: { message: "face_limit too high" } } }), "application/json")).toBe("Invalid params: face_limit too high");
  });
  it("reads plain JSON errors and event streams", () => {
    expect(errorText('{"error":"origin_denied"}')).toBe("origin_denied");
    expect(errorText('{"detail":"Bad session"}')).toBe("Bad session");
    expect(errorText('event: message\ndata: {"jsonrpc":"2.0","id":2,"error":{"message":"No session"}}\n\n', "text/event-stream")).toBe("No session");
  });
  it("trims text and HTML, and is empty for no body", () => {
    expect(errorText("<html><body><h1>Bad Request</h1></body></html>")).toBe("Bad Request");
    expect(errorText("")).toBe("");
  });
});

describe("fitArgs", () => {
  const schema = {
    properties: { prompt_text: { type: "string" }, family: { enum: ["hd", "smart_mesh"] }, texture_quality: { enum: ["standard", "detailed"] }, face_limit: { type: "integer" } },
    required: ["prompt_text", "family"],
  };
  it("drops fields the tool doesn't list and optional values it doesn't allow", () => {
    const r = fitArgs({ prompt_text: "a ship", family: "hd", texture_quality: "2k", pbr: true, face_limit: 5000 }, schema);
    expect(r.args).toEqual({ prompt_text: "a ship", family: "hd", face_limit: 5000 });
    expect(r.dropped).toEqual(["texture_quality=2k", "pbr"]);
  });
  it("keeps required values so Tripo's own error explains them", () => {
    expect(fitArgs({ prompt_text: "x", family: "nope" }, schema).args.family).toBe("nope");
  });
  it("passes everything through without a schema", () => {
    expect(fitArgs({ a: 1 }, undefined)).toEqual({ args: { a: 1 }, dropped: [] });
  });
  it("summarises a schema for the log", () => {
    expect(schemaSummary(schema)).toBe("prompt_text*, family*[hd|smart_mesh], texture_quality[standard|detailed], face_limit");
  });
});

describe("pickProtocol", () => {
  const refusal = "Tripo turned down the connection (400): Bad Request: Unsupported protocol version (supported versions: 2026-07-28,2025-11-25)";
  it("picks a version we know from Tripo's list", () => {
    expect(pickProtocol(refusal, "2025-06-18")).toBe("2025-11-25");
  });
  it("falls back to the newest listed, and ignores other errors or the same version", () => {
    expect(pickProtocol("Unsupported protocol version (supported versions: 2026-07-28, 2027-01-01)", "2025-11-25")).toBe("2027-01-01");
    expect(pickProtocol("Invalid params", "2025-11-25")).toBeNull();
    expect(pickProtocol(refusal, "2025-11-25")).toBeNull();
  });
});

describe("uploadHeaders", () => {
  it("sends the grant's headers once, lower-cased, with no second Content-Type", () => {
    expect(uploadHeaders({ "Content-Type": "image/webp", "x-amz-meta-owner": "me" }, "image/webp")).toEqual({ "content-type": "image/webp", "x-amz-meta-owner": "me" });
  });
  it("reads a [{name, value}] list and adds Content-Type only when missing", () => {
    expect(uploadHeaders([{ name: "x-oss-acl", value: "private" }], "image/png")).toEqual({ "x-oss-acl": "private", "content-type": "image/png" });
    expect(uploadHeaders(undefined, "image/jpeg")).toEqual({ "content-type": "image/jpeg" });
  });
});

describe("storageReason", () => {
  it("reads S3-style XML and falls back to text", () => {
    expect(storageReason("<Error><Code>SignatureDoesNotMatch</Code><Message>Bad sig</Message></Error>")).toBe("SignatureDoesNotMatch: Bad sig");
    expect(storageReason('{"error":"forbidden"}')).toBe("forbidden");
  });
});
