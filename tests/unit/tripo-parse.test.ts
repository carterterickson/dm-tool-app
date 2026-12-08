import { describe, expect, it } from "vitest";
import { find, findNumber, findString, modelIds, readRpc, taskState, toolData } from "@/features/models3d/tripo/parse";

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
