// A stand-in for Tripo (sign-in server + Studio MCP + file host) for local proof and e2e.
// Answers follow Tripo's published Studio MCP skill. Usage: node tripo-standin.mjs [port]
// Point the app at it: TRIPO_OAUTH_BASE=http://127.0.0.1:PORT TRIPO_MCP_URL=http://127.0.0.1:PORT/mcp
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const PORT = Number(process.argv[2] ?? 54410);
const BASE = `http://127.0.0.1:${PORT}`;
const HERE = path.dirname(fileURLToPath(import.meta.url));
const tasks = new Map(); // task_id -> { polls, kind, failed }
const log = [];

/** A tiny valid .glb: one coloured tetrahedron. */
function glb() {
  const pos = new Float32Array([0, 1, 0, -1, -1, 1, 1, -1, 1, 0, -1, -1]);
  const idx = new Uint16Array([0, 1, 2, 0, 2, 3, 0, 3, 1, 1, 3, 2]);
  const bin = Buffer.concat([Buffer.from(pos.buffer), Buffer.from(idx.buffer)]);
  const json = {
    asset: { version: "2.0", generator: "tripo-standin" },
    scene: 0, scenes: [{ nodes: [0] }], nodes: [{ mesh: 0 }],
    meshes: [{ primitives: [{ attributes: { POSITION: 0 }, indices: 1, material: 0 }] }],
    materials: [{ pbrMetallicRoughness: { baseColorFactor: [0.16, 0.41, 0.35, 1], metallicFactor: 0, roughnessFactor: 0.8 } }],
    buffers: [{ byteLength: bin.length }],
    bufferViews: [{ buffer: 0, byteOffset: 0, byteLength: 48 }, { buffer: 0, byteOffset: 48, byteLength: 24 }],
    accessors: [
      { bufferView: 0, componentType: 5126, count: 4, type: "VEC3", min: [-1, -1, -1], max: [1, 1, 1] },
      { bufferView: 1, componentType: 5123, count: 12, type: "SCALAR" },
    ],
  };
  let j = Buffer.from(JSON.stringify(json));
  j = Buffer.concat([j, Buffer.alloc((4 - (j.length % 4)) % 4, 0x20)]);
  const b = Buffer.concat([bin, Buffer.alloc((4 - (bin.length % 4)) % 4)]);
  const head = Buffer.alloc(12);
  head.write("glTF", 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(12 + 8 + j.length + 8 + b.length, 8);
  const ch = (len, type) => { const c = Buffer.alloc(8); c.writeUInt32LE(len, 0); c.write(type, 4); return c; };
  return Buffer.concat([head, ch(j.length, "JSON"), j, ch(b.length, "BIN\0"), b]);
}

const body = (req) => new Promise((r) => { const parts = []; req.on("data", (d) => parts.push(d)); req.on("end", () => r(Buffer.concat(parts))); });
const json = (res, code, o, headers = {}) => { res.writeHead(code, { "content-type": "application/json", ...headers }); res.end(JSON.stringify(o)); };
const text = (o) => ({ content: [{ type: "text", text: JSON.stringify(o) }] });

let failCreates = false;
let grantType = "";

function tool(name, args) {
  log.push({ name, args });
  if (name === "tripo_create_image_upload_grant") {
    // Signed like real cloud storage: these exact headers, nothing doubled.
    grantType = args.content_type;
    return text({ upload_grant: { upload_url: `${BASE}/upload/abc`, required_headers: { "Content-Type": args.content_type, "x-amz-meta-owner": "standin" }, object_key: "obj-key-1", expire_time: "2099-01-01T00:00:00Z" } });
  }
  if (name === "tripo_text_to_model" || name === "tripo_image_to_model") {
    if (failCreates) return { isError: true, ...text({ message: "Stand-in refuses every model right now.", action: "correct_input" }) };
    if (typeof args.prompt_text === "string" && args.prompt_text.includes("FAILME")) return { isError: true, ...text({ message: "Content moderation: try different words.", action: "correct_input" }) };
    const id = `task-${tasks.size + 1}`;
    tasks.set(id, { polls: 0, kind: name, failed: /FAILTASK/.test(args.prompt_text ?? "") });
    return text({ task_id: id, status: "accept" });
  }
  if (name === "tripo_get_model_task") {
    const t = tasks.get(args.task_id);
    if (!t) return { isError: true, ...text({ message: "Unknown task" }) };
    t.polls++;
    if (t.failed && t.polls > 1) return text({ task: { task_id: args.task_id, status: "fail", progress: 30, error_message: "Tripo couldn't build that shape." } });
    if (t.polls < 3) return text({ task: { task_id: args.task_id, status: "running", progress: t.polls * 40 } });
    return text({ task: { task_id: args.task_id, status: "success", progress: 100, credits_consumed: 45, model_ids: [`model-${args.task_id}`] } });
  }
  if (name === "tripo_get_model_asset") return text({ model: { model_id: args.model_id, model_url: `${BASE}/files/${args.model_id}.glb`, rendered_image_url: `${BASE}/files/render.webp` } });
  return { isError: true, ...text({ message: `Unknown tool ${name}` }) };
}

http.createServer(async (req, res) => {
  const url = new URL(req.url, BASE);
  const raw = await body(req);
  if (url.pathname === "/_log") return json(res, 200, { log, tasks: [...tasks.keys()] });
  // Test switch: /_fail?on=1 makes every new model refuse at once, like a server that turns all sends down.
  if (url.pathname === "/_fail") { failCreates = url.searchParams.get("on") === "1"; return json(res, 200, { failCreates }); }
  if (url.pathname === "/oauth2/register") return json(res, 201, { client_id: "standin-client", ...JSON.parse(raw.toString() || "{}") });
  if (url.pathname === "/oauth2/auth") {
    const back = new URL(url.searchParams.get("redirect_uri"));
    back.searchParams.set("code", "code-1");
    back.searchParams.set("state", url.searchParams.get("state"));
    res.writeHead(302, { location: back.toString() });
    return res.end();
  }
  if (url.pathname === "/oauth2/token") return json(res, 200, { access_token: "standin-access", refresh_token: "standin-refresh", expires_in: 3600, token_type: "bearer" });
  if (url.pathname === "/oauth2/revoke") return json(res, 200, {});
  if (url.pathname.startsWith("/upload/")) {
    const ok = req.method === "PUT" && req.headers["content-type"] === grantType && req.headers["x-amz-meta-owner"] === "standin";
    if (!ok) { res.writeHead(403, { "content-type": "application/xml" }); return res.end(`<?xml version="1.0"?><Error><Code>SignatureDoesNotMatch</Code><Message>The request signature we calculated does not match the signature you provided.</Message></Error>`); }
    res.writeHead(200); return res.end();
  }
  if (url.pathname === "/files/render.webp") { res.writeHead(200, { "content-type": "image/webp" }); return res.end(fs.readFileSync(path.join(HERE, "../../../src/features/sample/art/item-compass.webp"))); }
  if (url.pathname.startsWith("/files/")) { res.writeHead(200, { "content-type": "model/gltf-binary" }); return res.end(glb()); }
  if (url.pathname === "/mcp") {
    if (req.headers.authorization !== "Bearer standin-access") return json(res, 401, { error: "unauthorized" });
    const msg = JSON.parse(raw.toString());
    // Like the real server (Dec 8 2026): only these protocol versions are taken.
    const SUPPORTED = ["2026-07-28", "2025-11-25"];
    const asked = msg.method === "initialize" ? msg.params?.protocolVersion : req.headers["mcp-protocol-version"];
    if (asked && !SUPPORTED.includes(asked)) { res.writeHead(400, { "content-type": "text/plain" }); return res.end(`Bad Request: Unsupported protocol version (supported versions: ${SUPPORTED.join(",")})`); }
    if (msg.method === "initialize") return json(res, 200, { jsonrpc: "2.0", id: msg.id, result: { protocolVersion: msg.params?.protocolVersion ?? "2025-11-25", capabilities: { tools: {} }, serverInfo: { name: "tripo-standin", version: "1" } } }, { "mcp-session-id": "s1" });
    if (!("id" in msg)) { res.writeHead(202); return res.end(); }
    if (msg.method === "tools/list") {
      const model = { family: { type: "string", enum: ["hd", "smart_mesh"] }, model_version: { type: "string" }, texture: { type: "boolean" }, pbr: { type: "boolean" }, texture_quality: { type: "string", enum: ["standard", "detailed"] }, geometry_quality: { type: "string", enum: ["standard", "detailed"] }, face_limit: { type: "integer" }, idempotency_key: { type: "string" } };
      const tools = [
        { name: "tripo_create_image_upload_grant", inputSchema: { type: "object", properties: { content_type: { type: "string" }, size_bytes: { type: "integer" } }, required: ["content_type", "size_bytes"] } },
        { name: "tripo_text_to_model", inputSchema: { type: "object", properties: { ...model, prompt_text: { type: "string" }, negative_prompt_text: { type: "string" } }, required: ["prompt_text", "family", "model_version", "texture"] } },
        { name: "tripo_image_to_model", inputSchema: { type: "object", properties: { ...model, image_key: { type: "string" } }, required: ["image_key", "family", "model_version", "texture"] } },
        { name: "tripo_get_model_task", inputSchema: { type: "object", properties: { task_id: { type: "string" } }, required: ["task_id"] } },
        { name: "tripo_get_model_asset", inputSchema: { type: "object", properties: { model_id: { type: "string" } }, required: ["model_id"] } },
      ];
      return json(res, 200, { jsonrpc: "2.0", id: msg.id, result: { tools } });
    }
    if (msg.method === "tools/call" && /BAD400/.test(msg.params.arguments?.prompt_text ?? "")) {
      // Like a strict server: a bad argument is an HTTP 400 carrying a JSON-RPC error.
      return json(res, 400, { jsonrpc: "2.0", id: msg.id, error: { code: -32602, message: "Invalid params", data: { message: "face_limit must be at most 20000" } } });
    }
    if (msg.method === "tools/call") {
      // Answer as an event stream, like a real Streamable HTTP server can.
      res.writeHead(200, { "content-type": "text/event-stream" });
      return res.end(`event: message\ndata: ${JSON.stringify({ jsonrpc: "2.0", id: msg.id, result: tool(msg.params.name, msg.params.arguments ?? {}) })}\n\n`);
    }
    return json(res, 200, { jsonrpc: "2.0", id: msg.id, error: { code: -32601, message: "no" } });
  }
  json(res, 404, { error: "not found" });
}).listen(PORT, "127.0.0.1", () => console.log(`Tripo stand-in on ${BASE}`));
