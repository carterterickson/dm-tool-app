import "server-only";
import { tripoHosts } from "./config";
import { readRpc, toolData, type McpToolResult } from "./parse";

// A small MCP client for Tripo Studio over Streamable HTTP: initialize, then call tools.
// One session per server action; Tripo's tool descriptions and schemas are the contract.

export class TripoError extends Error {
  constructor(
    message: string,
    readonly data: Record<string, unknown> = {},
  ) {
    super(message);
  }
}

export async function tripoSession(token: string) {
  const url = tripoHosts().mcp;
  let session = "";
  let id = 0;
  const send = async (method: string, params: unknown, notify = false) => {
    const msg = notify ? { jsonrpc: "2.0", method, params } : { jsonrpc: "2.0", id: ++id, method, params };
    const res = await fetch(url, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        accept: "application/json, text/event-stream",
        authorization: `Bearer ${token}`,
        "mcp-protocol-version": "2025-06-18",
        ...(session ? { "mcp-session-id": session } : {}),
      },
      body: JSON.stringify(msg),
      signal: AbortSignal.timeout(40_000),
    });
    session = res.headers.get("mcp-session-id") ?? session;
    if (res.status === 401 || res.status === 403) throw new TripoError("Tripo turned the sign-in down. Connect Tripo again.", { status: res.status });
    if (notify) return null;
    const body = await res.text();
    if (!res.ok) throw new TripoError(`Tripo answered ${res.status}.`, { status: res.status });
    const rpc = readRpc(body, res.headers.get("content-type") ?? "", id);
    if (!rpc) throw new TripoError("Tripo's answer couldn't be read.");
    if (rpc.error) throw new TripoError(rpc.error.message || "Tripo turned that down.");
    return rpc.result;
  };
  await send("initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "dm-tool", version: "1" } });
  await send("notifications/initialized", {}, true);
  return {
    /** Calls a Tripo tool and returns its JSON answer. Tool errors throw with Tripo's message. */
    async call(name: string, args: Record<string, unknown>) {
      const r = (await send("tools/call", { name, arguments: args })) as McpToolResult;
      const data = toolData(r ?? {});
      if (r?.isError) {
        const msg = typeof data.message === "string" ? data.message : typeof data.error === "string" ? data.error : "Tripo turned that down.";
        throw new TripoError(msg.slice(0, 500), data);
      }
      return data;
    },
  };
}
