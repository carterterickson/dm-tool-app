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
