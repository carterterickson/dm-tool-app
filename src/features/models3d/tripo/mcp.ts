import "server-only";
import { tripoHosts } from "./config";
import { errorText, fitArgs, pickProtocol, readRpc, schemaSummary, toolData, MCP_PROTOCOL, type McpToolResult } from "./parse";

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

/** Plain words for each step, used in errors the DM reads. */
const STEP: Record<string, string> = {
  initialize: "the connection",
  "tools/list": "the tool list",
  tripo_create_image_upload_grant: "the picture upload",
  tripo_image_to_model: "the model from the picture",
  tripo_text_to_model: "the model from the words",
  tripo_get_model_task: "the progress check",
  tripo_get_model_asset: "the model download",
  generate_3d_model: "the model",
  get_job_status: "the progress check",
  get_download_links: "the model download",
};

/** An MCP session with a 3D service. Defaults to Tripo; Rapid Assets passes its own address and name. */
export async function tripoSession(token: string, url: string = tripoHosts().mcp, label = "Tripo") {
  const tag = label === "Tripo" ? "[tripo]" : "[rapid]";
  let session = "";
  let version: string = MCP_PROTOCOL;
  let id = 0;
  const send = async (method: string, params: unknown, notify = false, step = method) => {
    const msg = notify ? { jsonrpc: "2.0", method, params } : { jsonrpc: "2.0", id: ++id, method, params };
    const res = await fetch(url, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        accept: "application/json, text/event-stream",
        authorization: `Bearer ${token}`,
        "mcp-protocol-version": version,
        ...(session ? { "mcp-session-id": session } : {}),
      },
      body: JSON.stringify(msg),
      signal: AbortSignal.timeout(40_000),
    });
    session = res.headers.get("mcp-session-id") ?? session;
    if (notify) return null;
    const body = await res.text();
    if (!res.ok) {
      const why = errorText(body, res.headers.get("content-type") ?? "");
      // Server log only: the step, status and Tripo's words. No token, no signed links.
      console.warn(`${tag} ${step} -> HTTP ${res.status}: ${why || "(no body)"}`);
      if (res.status === 401) throw new TripoError(`${label} turned the sign-in down. Connect ${label} again.`, { status: res.status });
      throw new TripoError(`${label} turned down ${STEP[step] ?? step} (${res.status})${why ? `: ${why}` : "."}`, { status: res.status });
    }
    const rpc = readRpc(body, res.headers.get("content-type") ?? "", id);
    if (!rpc) throw new TripoError(`${label}'s answer couldn't be read.`);
    if (rpc.error) {
      console.warn(`${tag} ${step} -> RPC error: ${rpc.error.message ?? "(no message)"}`);
      throw new TripoError(`${label} turned down ${STEP[step] ?? step}: ${rpc.error.message || "no reason given"}`);
    }
    return rpc.result;
  };
  // Tripo moves its MCP protocol forward; when it names the versions it takes, use one and retry once.
  const init = () => send("initialize", { protocolVersion: version, capabilities: {}, clientInfo: { name: "dm-tool", version: "1" } });
  let hello: unknown;
  try {
    hello = await init();
  } catch (e) {
    const next = e instanceof TripoError ? pickProtocol(e.message, version) : null;
    if (!next) throw e;
    version = next;
    session = "";
    hello = await init();
  }
  const agreed = (hello as { protocolVersion?: unknown } | null)?.protocolVersion;
  if (typeof agreed === "string" && agreed) version = agreed;
  await send("notifications/initialized", {}, true);
  // The connected tool list is the contract: read it once, then fit each call to its schema.
  let schemas: Map<string, unknown> | null = null;
  const schemaFor = async (name: string) => {
    if (!schemas) {
      schemas = new Map();
      try {
        const list = (await send("tools/list", {}, false, "tools/list")) as { tools?: { name: string; inputSchema?: unknown }[] } | null;
        for (const t of list?.tools ?? []) schemas.set(t.name, t.inputSchema);
      } catch (e) {
        console.warn(`${tag} tools/list failed: ${e instanceof Error ? e.message : e}`);
      }
    }
    return schemas.get(name);
  };
  return {
    /** Calls a Tripo tool and returns its JSON answer. Tool errors throw with Tripo's message. */
    async call(name: string, raw: Record<string, unknown>) {
      const schema = await schemaFor(name);
      if (schemas?.size && !schemas.has(name)) throw new TripoError(`${label}'s connection doesn't offer ${STEP[name] ?? name} right now.`);
      const { args, dropped } = fitArgs(raw, schema);
      if (schema && !/^(tripo_)?get_/.test(name)) console.info(`${tag} ${name} schema: ${schemaSummary(schema)}${dropped.length ? ` | dropped: ${dropped.join(", ")}` : ""}`);
      const r = (await send("tools/call", { name, arguments: args }, false, name)) as McpToolResult;
      const data = toolData(r ?? {});
      if (r?.isError) {
        const msg = typeof data.message === "string" ? data.message : typeof data.error === "string" ? data.error : `${label} turned that down.`;
        console.warn(`${tag} ${name} -> tool error: ${msg.slice(0, 300)}`);
        throw new TripoError(msg.slice(0, 500), data);
      }
      return data;
    },
  };
}
