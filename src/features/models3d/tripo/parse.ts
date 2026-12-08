// Reading Tripo Studio MCP answers. Pure and tested. The tool answers are JSON inside MCP
// content; field names follow Tripo's published skill (task_id, status, model_ids, model_url),
// read tolerantly because the connected schema is the contract and may nest them.

export type McpToolResult = { content?: { type: string; text?: string }[]; structuredContent?: unknown; isError?: boolean };

/** A Streamable HTTP answer is JSON or an event stream; returns the JSON-RPC message with our id. */
export function readRpc(body: string, contentType: string, id: number): { result?: unknown; error?: { message?: string } } | null {
  const msgs: unknown[] = [];
  if (contentType.includes("text/event-stream")) {
    for (const block of body.split(/\r?\n\r?\n/)) {
      const data = block
        .split(/\r?\n/)
        .filter((l) => l.startsWith("data:"))
        .map((l) => l.slice(5).trimStart())
        .join("\n");
      if (data) {
        try {
          msgs.push(JSON.parse(data));
        } catch {
          /* not JSON: skip */
        }
      }
    }
  } else if (body.trim()) {
    try {
      const j = JSON.parse(body);
      msgs.push(...(Array.isArray(j) ? j : [j]));
    } catch {
      return null;
    }
  }
  const hit = msgs.find((m) => !!m && typeof m === "object" && (m as { id?: unknown }).id === id);
  return (hit as { result?: unknown; error?: { message?: string } }) ?? null;
}

/** The tool's own answer: structured content, or the JSON in its first text block. */
export function toolData(r: McpToolResult): Record<string, unknown> {
  if (r.structuredContent && typeof r.structuredContent === "object") return r.structuredContent as Record<string, unknown>;
  const text = (r.content ?? []).filter((c) => c.type === "text" && c.text).map((c) => c.text!).join("\n");
  try {
    const j = JSON.parse(text);
    if (j && typeof j === "object") return j as Record<string, unknown>;
  } catch {
    /* plain text */
  }
  return { message: text };
}

/** First value under `key` anywhere in the object, breadth-first. */
export function find(obj: unknown, key: string): unknown {
  const queue: unknown[] = [obj];
  for (let n = 0; queue.length && n < 500; n++) {
    const cur = queue.shift();
    if (!cur || typeof cur !== "object") continue;
    if (!Array.isArray(cur) && key in (cur as object)) return (cur as Record<string, unknown>)[key];
    queue.push(...Object.values(cur as object));
  }
  return undefined;
}

export const findString = (obj: unknown, ...keys: string[]) => {
  for (const k of keys) {
    const v = find(obj, k);
    if (typeof v === "string" && v) return v;
    if (typeof v === "number") return String(v);
  }
  return null;
};

export const findNumber = (obj: unknown, ...keys: string[]) => {
  for (const k of keys) {
    const v = find(obj, k);
    const n = typeof v === "string" ? Number(v) : v;
    if (typeof n === "number" && Number.isFinite(n)) return n;
  }
  return null;
};

export type TaskState = "pending" | "running" | "done" | "failed" | "cancelled" | "expired";

/** Tripo task states → ours. Unknown states stay pending (Tripo's guidance: unresolved). */
export function taskState(status: string | null): TaskState {
  const s = (status ?? "").toLowerCase();
  if (["success", "succeeded", "completed", "done"].includes(s)) return "done";
  if (["fail", "failed", "error", "banned"].includes(s)) return "failed";
  if (["cancel", "cancelled", "canceled"].includes(s)) return "cancelled";
  if (["expire", "expired"].includes(s)) return "expired";
  if (["running", "processing", "finalizing", "in_progress"].includes(s)) return "running";
  return "pending";
}

/** The model ids a finished task hands back. */
export function modelIds(task: unknown): string[] {
  const v = find(task, "model_ids");
  if (Array.isArray(v)) return v.filter((x): x is string => typeof x === "string");
  const one = findString(task, "model_id");
  return one ? [one] : [];
}

/** Tripo's own words from a refused HTTP answer: a JSON-RPC error, a JSON error field, or short text. */
export function errorText(body: string, contentType = ""): string {
  const pick = (j: unknown): string | null => {
    if (!j || typeof j !== "object") return null;
    const o = j as Record<string, unknown>;
    const e = o.error;
    if (e && typeof e === "object") {
      const eo = e as Record<string, unknown>;
      const msg = typeof eo.message === "string" ? eo.message : null;
      const data = eo.data && typeof eo.data === "object" ? (eo.data as Record<string, unknown>) : null;
      const detail = data ? (typeof data.message === "string" ? data.message : typeof data.detail === "string" ? data.detail : null) : null;
      return [msg, detail && detail !== msg ? detail : null].filter(Boolean).join(": ") || null;
    }
    if (typeof e === "string") return typeof o.message === "string" ? `${e}: ${o.message}` : e;
    if (typeof o.message === "string") return o.message;
    if (typeof o.detail === "string") return o.detail;
    return null;
  };
  const text = body.trim();
  if (!text) return "";
  if (contentType.includes("text/event-stream")) {
    for (const line of text.split(/\r?\n/)) {
      if (!line.startsWith("data:")) continue;
      try {
        const got = pick(JSON.parse(line.slice(5).trim()));
        if (got) return got.slice(0, 400);
      } catch {
        /* skip */
      }
    }
  }
  try {
    const got = pick(JSON.parse(text));
    if (got) return got.slice(0, 400);
  } catch {
    /* plain text */
  }
  return text.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim().slice(0, 200);
}

type Schema = { properties?: Record<string, { enum?: unknown[]; type?: string | string[] }>; required?: string[]; additionalProperties?: unknown };

/**
 * Fits our arguments to the tool's published input schema: drops fields the tool doesn't list
 * and optional values outside its allowed list. Returns what was dropped so it can be logged.
 * Required fields are kept as they are, so Tripo's own error explains a real mismatch.
 */
export function fitArgs(args: Record<string, unknown>, schema: unknown): { args: Record<string, unknown>; dropped: string[] } {
  const s = (schema && typeof schema === "object" ? schema : {}) as Schema;
  const props = s.properties;
  if (!props || !Object.keys(props).length) return { args, dropped: [] };
  const required = new Set(s.required ?? []);
  const out: Record<string, unknown> = {};
  const dropped: string[] = [];
  for (const [k, v] of Object.entries(args)) {
    const p = props[k];
    if (!p) {
      if (s.additionalProperties === false || !required.has(k)) {
        dropped.push(k);
        continue;
      }
    }
    if (p?.enum && !p.enum.includes(v) && !required.has(k)) {
      dropped.push(`${k}=${String(v)}`);
      continue;
    }
    out[k] = v;
  }
  return { args: out, dropped };
}

/** Short summary of a tool schema for the server log: field names, required marks, allowed values. */
export function schemaSummary(schema: unknown): string {
  const s = (schema && typeof schema === "object" ? schema : {}) as Schema;
  const req = new Set(s.required ?? []);
  return Object.entries(s.properties ?? {})
    .map(([k, p]) => `${k}${req.has(k) ? "*" : ""}${p.enum ? `[${p.enum.join("|")}]` : ""}`)
    .join(", ");
}

/** The MCP protocol version we ask for first. Tripo listed 2026-07-28 and 2025-11-25 on Dec 8 2026. */
export const MCP_PROTOCOL = "2025-11-25";
const KNOWN_PROTOCOLS = ["2025-11-25", "2025-06-18"];

/**
 * From an "Unsupported protocol version (supported versions: a,b)" refusal, the version to retry
 * with: one we know first, else the newest listed. Null when the error isn't about the version.
 */
export function pickProtocol(message: string, current: string): string | null {
  const m = /unsupported protocol version[^]*?supported versions?:\s*([0-9,\s-]+)/i.exec(message);
  if (!m) return null;
  const listed = m[1].split(/[,\s]+/).filter((v) => /^\d{4}-\d{2}-\d{2}$/.test(v));
  const pick = KNOWN_PROTOCOLS.find((v) => listed.includes(v)) ?? [...listed].sort().reverse()[0];
  return pick && pick !== current ? pick : null;
}

/**
 * Headers for the picture upload: exactly the ones Tripo's grant requires (object or
 * [{name, value}] list), plus Content-Type only when the grant doesn't set it. Keys are
 * lower-cased so a signed "Content-Type" is never sent twice under two spellings.
 */
export function uploadHeaders(required: unknown, type: string): Record<string, string> {
  const out: Record<string, string> = {};
  const add = (k: unknown, v: unknown) => {
    if (typeof k === "string" && k.trim() && (typeof v === "string" || typeof v === "number")) out[k.trim().toLowerCase()] = String(v);
  };
  if (Array.isArray(required)) {
    for (const h of required) if (h && typeof h === "object") add((h as Record<string, unknown>).name ?? (h as Record<string, unknown>).key, (h as Record<string, unknown>).value);
  } else if (required && typeof required === "object") {
    for (const [k, v] of Object.entries(required)) add(k, Array.isArray(v) ? v[0] : v);
  }
  if (!out["content-type"]) out["content-type"] = type;
  return out;
}

/** Storage's own reason from a refused upload or download (S3-style XML or JSON), short. */
export function storageReason(body: string): string {
  const code = /<Code>([^<]+)<\/Code>/i.exec(body)?.[1];
  const msg = /<Message>([^<]+)<\/Message>/i.exec(body)?.[1];
  if (code || msg) return [code, msg].filter(Boolean).join(": ").slice(0, 200);
  return errorText(body);
}
