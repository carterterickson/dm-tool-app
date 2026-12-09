// A stand-in for Tripo (sign-in server + Studio MCP + file host) for local proof and e2e.
// Answers follow Tripo's published Studio MCP skill. Usage: node tripo-standin.mjs [port]
// Point the app at it: TRIPO_OAUTH_BASE=http://127.0.0.1:PORT TRIPO_MCP_URL=http://127.0.0.1:PORT/mcp
// Rapid Assets lives under /ra (RAPID_BASE=http://127.0.0.1:PORT/ra), shaped like Rapid's published
// tool list (@imagination-ai/rapid-assets-mcp 0.1.0 dist/tool-snapshot.json).
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const PORT = Number(process.argv[2] ?? 54410);
const BASE = `http://127.0.0.1:${PORT}`;
const HERE = path.dirname(fileURLToPath(import.meta.url));
const tasks = new Map(); // task_id -> { polls, kind, failed }
const log = [];
// A ~20 MB PNG of noise (noise barely compresses), made once with sharp from the app's deps.
let big = null;
function bigPng() {
  return big;
}
{
  const { default: sharp } = await import("sharp");
  const w = 2400, h = 3200, raw = Buffer.alloc(w * h * 3);
  for (let i = 0; i < raw.length; i++) raw[i] = (Math.random() * 256) | 0;
  big = await sharp(raw, { raw: { width: w, height: h, channels: 3 } }).png({ compressionLevel: 0 }).toBuffer();
}
const paints = []; // prompts sent to the Cloudflare picture stand-in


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
  // Rapid Assets
  if (name === "upload_image") return text({ url: `${BASE}/ra/uploads/${args.filename}`, bytes: Buffer.from(args.data_base64 ?? "", "base64").length });
  if (name === "generate_3d_model") {
    if (failCreates) return { isError: true, ...text({ error: "Stand-in refuses every model right now." }) };
    if (args.quality === "high" && !args.image_url) return { isError: true, ...text({ error: "quality \"high\" needs image_url" }) };
    const id = `3d_${tasks.size + 1}`;
    tasks.set(id, { polls: 0, kind: name, failed: /FAILTASK/.test(args.prompt ?? "") });
    return text({ job_id: id, status: "pending", credits_reserved: args.quality === "high" ? 65 : 35 });
  }
  if (name === "generate_image") {
    if (failCreates) return { isError: true, ...text({ error: "Stand-in refuses every model right now." }) };
    const id = `img_${tasks.size + 1}`;
    tasks.set(id, { polls: 0, kind: name, prompt: args.prompt });
    return text({ job_id: id, status: "pending" });
  }
  if (name === "list_projects") return text({ projects: [{ id: "proj-1", name: "Saltmarch art" }] });
  if (name === "list_generations") return text({ items: [{ job_id: "img_old_seraphine", kind: "image", status: "completed", prompt: "Seraphine Vold, full-body action pose", created_at: "2026-12-09T05:03:00Z" }], next_cursor: null });
  // Real Rapid pictures are big PNGs (Carter's first import was over 15 MB, Dec 9).
  if (name === "get_download_links" && args.job_id === "img_old_seraphine") return text({ job_id: args.job_id, images: [{ url: `${BASE}/files/big.png` }] });
  if (name === "get_download_links" && String(args.job_id).startsWith("img_")) return text({ job_id: args.job_id, images: [{ url: `${BASE}/files/picture.webp` }] });
  if (name === "get_job_status" && String(args.job_id).startsWith("img_")) {
    const t = tasks.get(args.job_id);
    if (!t) return { isError: true, ...text({ error: "Unknown job" }) };
    t.polls++;
    if (t.polls < 2) return text({ job_id: args.job_id, status: "pending" });
    return text({ job_id: args.job_id, status: "completed", credits_charged: 5 });
  }
  if (name === "get_job_status") {
    const t = tasks.get(args.job_id);
    if (!t) return { isError: true, ...text({ error: "Unknown job" }) };
    t.polls++;
    if (t.failed && t.polls > 1) return text({ job_id: args.job_id, status: "failed", error: "Rapid couldn't build that." });
    if (t.polls < 3) return text({ job_id: args.job_id, status: "pending" });
    return text({ job_id: args.job_id, status: "completed", credits_charged: 35, preview_url: `${BASE}/files/render.webp` });
  }
  if (name === "get_download_links") return text({ job_id: args.job_id, format: args.format, url: `${BASE}/files/${args.job_id}.glb`, expires_in: 600 });
  if (name === "tripo_get_model_asset") return text({ model: { model_id: args.model_id, model_url: `${BASE}/files/${args.model_id}.glb`, rendered_image_url: `${BASE}/files/render.webp` } });
  return { isError: true, ...text({ message: `Unknown tool ${name}` }) };
}

http.createServer(async (req, res) => {
  const url = new URL(req.url, BASE);
  const raw = await body(req);
  if (url.pathname === "/_log") return json(res, 200, { log, paints, tasks: [...tasks.keys()] });
  // Cloudflare Workers AI stand-in for the concept picture (CLOUDFLARE_AI_BASE=BASE/client/v4).
  // FLUX.2 takes multipart fields; keep the prompt so a test can check the brief went in.
  if (/^\/client\/v4\/accounts\/[^/]+\/ai\/run\//.test(url.pathname)) {
    const m = /name="prompt"\r\n\r\n([\s\S]*?)\r\n--/.exec(raw.toString());
    paints.push(m ? m[1] : raw.toString().slice(0, 2000));
    const img = fs.readFileSync(path.join(HERE, "../../../src/features/sample/art/pc-wren.webp")).toString("base64");
    return json(res, 200, { result: { image: img }, success: true });
  }
  // Test switch: /_fail?on=1 makes every new model refuse at once, like a server that turns all sends down.
  if (url.pathname === "/_fail") { failCreates = url.searchParams.get("on") === "1"; return json(res, 200, { failCreates }); }
  // Rapid Assets sign-in paths map onto the same stand-in sign-in.
  const RA = { "/ra/backend/oauth/register": "/oauth2/register", "/ra/connect/authorize": "/oauth2/auth", "/ra/backend/oauth/token": "/oauth2/token", "/ra/backend/oauth/revoke": "/oauth2/revoke" };
  if (RA[url.pathname]) { log.push({ name: `ra:${url.pathname}`, args: {} }); url.pathname = RA[url.pathname]; }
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
    log.push({ name: "upload", args: { bytes: raw.length } });
    res.writeHead(200); return res.end();
  }
  if (url.pathname === "/files/big.png") { res.writeHead(200, { "content-type": "image/png" }); return res.end(bigPng()); }
  if (url.pathname === "/files/picture.webp") { res.writeHead(200, { "content-type": "image/webp" }); return res.end(fs.readFileSync(path.join(HERE, "../../../src/features/sample/art/pc-wren.webp"))); }
  if (url.pathname === "/files/render.webp") { res.writeHead(200, { "content-type": "image/webp" }); return res.end(fs.readFileSync(path.join(HERE, "../../../src/features/sample/art/item-compass.webp"))); }
  // Like Tripo's real files: the .glb uses EXT_meshopt_compression (made with gltf-transform meshopt).
  if (url.pathname.startsWith("/files/")) { res.writeHead(200, { "content-type": "model/gltf-binary" }); return res.end(fs.readFileSync(path.join(HERE, "tripo-meshopt.glb"))); }
  if (url.pathname === "/mcp" || url.pathname === "/ra/mcp") {
    const rapid = url.pathname === "/ra/mcp";
    if (req.headers.authorization !== "Bearer standin-access") return json(res, 401, { error: "unauthorized" });
    const msg = JSON.parse(raw.toString());
    // Like the real server (Dec 8 2026): only these protocol versions are taken.
    const SUPPORTED = ["2026-07-28", "2025-11-25"];
    const asked = msg.method === "initialize" ? msg.params?.protocolVersion : req.headers["mcp-protocol-version"];
    if (asked && !SUPPORTED.includes(asked)) { res.writeHead(400, { "content-type": "text/plain" }); return res.end(`Bad Request: Unsupported protocol version (supported versions: ${SUPPORTED.join(",")})`); }
    if (msg.method === "initialize") return json(res, 200, { jsonrpc: "2.0", id: msg.id, result: { protocolVersion: msg.params?.protocolVersion ?? "2025-11-25", capabilities: { tools: {} }, serverInfo: { name: "tripo-standin", version: "1" } } }, { "mcp-session-id": "s1" });
    if (!("id" in msg)) { res.writeHead(202); return res.end(); }
    if (msg.method === "tools/list" && rapid) {
      const tools = [
        { name: "upload_image", inputSchema: { type: "object", properties: { data_base64: { type: "string" }, filename: { type: "string" } }, required: ["data_base64", "filename"] } },
        { name: "generate_3d_model", inputSchema: { type: "object", properties: { prompt: { type: "string" }, image_url: { type: "string" }, quality: { type: "string", enum: ["standard", "high"] }, texture: { type: "boolean" }, pbr: { type: "boolean" }, face_limit: { type: "integer" }, asset_type: { type: "string" }, apply_style_spec: { type: "boolean" }, project: { type: "string" }, project_name: { type: "string" }, wait_seconds: { type: "integer" } } } },
        { name: "get_job_status", inputSchema: { type: "object", properties: { job_id: { type: "string" }, wait_seconds: { type: "integer" } }, required: ["job_id"] } },
        { name: "get_download_links", inputSchema: { type: "object", properties: { job_id: { type: "string" }, format: { type: "string" } }, required: ["job_id"] } },
        { name: "generate_image", inputSchema: { type: "object", properties: { prompt: { type: "string" }, aspect_ratio: { type: "string" }, model: { type: "string" }, transparent: { type: "boolean" }, asset_type: { type: "string" }, apply_style_spec: { type: "boolean" }, project: { type: "string" }, project_name: { type: "string" }, wait_seconds: { type: "integer" } }, required: ["prompt"] } },
        { name: "list_projects", inputSchema: { type: "object", properties: { limit: { type: "integer" } } } },
        { name: "list_generations", inputSchema: { type: "object", properties: { project: { type: "string" }, kind: { type: "string" }, limit: { type: "integer" }, cursor: { type: "string" } } } },
      ];
      return json(res, 200, { jsonrpc: "2.0", id: msg.id, result: { tools } });
    }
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
