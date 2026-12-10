import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { TYPES, typeDef } from "@/features/lore/registry";
import { ART, buildSample, filler, resolveText, type Row } from "@/features/sample/build";
import { ENTITIES } from "@/features/sample/content";

let n = 0;
const uuid = () => `00000000-0000-4000-8000-${String(++n).padStart(12, "0")}`;
const assets = Object.fromEntries(Object.keys(ART).map((a) => [a, { id: uuid(), path: `w/${a}.webp`, bytes: 1 }]));
const batches = buildSample({
  worldId: uuid(), campaignId: uuid(), userId: uuid(), now: new Date("2026-12-03T12:00:00Z"), uuid,
  library: { "brine-ghoul": uuid(), "lamp-prayer": uuid(), "tidecaller-shell": uuid() }, assets,
});
const rows = (table: string) => batches.filter((b) => b.table === table && !b.update).flatMap((b) => b.rows);
const entities = rows("entities");
const ids = new Set(entities.map((e) => e.id));

describe("sample world", () => {
  it("has at least one entity of every type", () => {
    const types = new Set(entities.map((e) => e.type));
    for (const t of TYPES) expect(types, t.key).toContain(t.key);
  });

  it("hand-writes every current type (fillers are only for types added later)", () => {
    const written = new Set(ENTITIES.map((e) => e.type));
    expect(TYPES.filter((t) => !written.has(t.key)).map((t) => t.key)).toEqual([]);
  });

  it("has unique refs and resolves every @{ref}", () => {
    const refs = ENTITIES.map((e) => e.ref);
    expect(new Set(refs).size).toBe(refs.length);
    const text = JSON.stringify(batches);
    expect(text).not.toMatch(/@\{/);
  });

  it("points every link field at a sample entity", () => {
    for (const e of ENTITIES) {
      for (const [k, v] of Object.entries(e.fields ?? {})) {
        const f = typeDef(e.type).fields.find((x) => x.key === k);
        expect(f, `${e.ref}.${k} is not a field of ${e.type}`).toBeTruthy();
        if (f?.kind === "link" && v) expect(ENTITIES.some((x) => x.ref === v), `${e.ref}.${k} → ${v}`).toBe(true);
        if (f?.options && f.kind === "select") expect(f.options, `${e.ref}.${k}`).toContain(v);
      }
      if (e.status) expect(typeDef(e.type).statuses, `${e.ref} status`).toContain(e.status);
      if (e.parent) expect(ENTITIES.some((x) => x.ref === e.parent)).toBe(true);
    }
  });

  it("keeps DM-only fields out of the player-safe row", () => {
    for (const e of entities) {
      const dmKeys = typeDef(e.type as string).fields.filter((f) => f.dm).map((f) => f.key);
      for (const k of Object.keys(e.fields as object)) expect(dmKeys, `${e.name}.${k}`).not.toContain(k);
    }
    const secret = rows("entity_secrets").find((s) => s.entity_id === entities.find((e) => e.name === "Lord Aldric Fenmoor")!.id)!;
    expect((secret.body as { md: string }).md).toMatch(/wreckers/);
  });

  it("inserts parents before children and links only to known entities", () => {
    const seen = new Set<unknown>();
    for (const b of batches.filter((x) => x.table === "entities")) {
      for (const r of b.rows) if (r.parent_id) expect(seen.has(r.parent_id)).toBe(true);
      for (const r of b.rows) seen.add(r.id);
    }
    for (const l of rows("entity_links")) {
      expect(ids.has(l.source_id)).toBe(true);
      expect(ids.has(l.target_id)).toBe(true);
    }
    for (const r of rows("relationships")) expect(ids.has(r.from_id) && ids.has(r.to_id)).toBe(true);
  });

  it("fills sessions: three played with recaps and logs, one prepped", () => {
    const sessions = rows("sessions");
    expect(sessions.filter((s) => s.status === "played")).toHaveLength(3);
    expect(sessions.every((s) => s.status !== "played" || (s.recap as string).includes("@["))).toBe(true);
    const prepped = sessions.find((s) => s.status === "prepped")!;
    const items = (prepped.prep as { sections: { items: unknown[] }[] }).sections.flatMap((s) => s.items);
    expect(items.length).toBeGreaterThan(10);
    const kinds = ["note", "reveal", "moment", "roll", "improvised", "combat", "loot", "thread", "clue"];
    for (const e of rows("session_events")) expect(kinds).toContain(e.kind);
  });

  it("plans session 4 around blocks with spares, so Run's Off script can swap one in (note on #343)", () => {
    const s4 = rows("sessions").find((s) => s.number === 4)!;
    const blocks = (s4.prep as { blocks?: { order: string[]; spares: string[] } }).blocks!;
    const ents = new Map(rows("entities").map((e) => [e.id, e]));
    expect(blocks.order).toHaveLength(3);
    expect(blocks.spares).toHaveLength(2);
    for (const id of [...blocks.order, ...blocks.spares]) expect(ents.get(id)?.type).toBe("block");
  });

  it("gives every picture a file and every map an image", () => {
    for (const a of Object.keys(ART)) expect(existsSync(join(process.cwd(), "src/features/sample/art", `${a}.webp`)), a).toBe(true);
    for (const m of rows("maps")) expect(m.asset_id).toBeTruthy();
    const portraits = rows("asset_links").filter((l: Row) => l.role === "portrait");
    expect(portraits.length).toBeGreaterThanOrEqual(15);
    expect(readFileSync(join(process.cwd(), "src/features/sample/art/map-world.webp")).subarray(8, 12).toString()).toBe("WEBP");
  });

  it("resolves library mentions and leaves unknown refs as text", () => {
    const names = new Map([["a", { id: "11111111-1111-4111-8111-111111111111", name: "Ann" }]]);
    expect(resolveText("@{a} and @{lib:brine-ghoul} and @{zzz}", names, { "brine-ghoul": "x" })).toBe("@[Ann](11111111-1111-4111-8111-111111111111) and @[Brine Ghoul](lib:x) and zzz");
    // An encounter's monster line links the Library entry bare (#126: the sample meter showed no CR).
    expect(resolveText("2 × Brine Ghoul @{libid:brine-ghoul} (CR 1)", names, { "brine-ghoul": "x" })).toBe("2 × Brine Ghoul @lib:x (CR 1)");
  });

  it("makes a usable filler for a new type", () => {
    const f = filler({ key: "omen", label: "Omen", plural: "Omens", badge: "O", scope: "world", statuses: [], summaryHint: "", fields: [{ key: "sign", label: "Sign", kind: "select", options: ["comet"] }] });
    expect(f.fields).toEqual({ sign: "comet" });
  });
});

describe("complete", () => {
  it("fills missing columns by kind", async () => {
    const { complete } = await import("@/features/sample/build");
    expect(complete([{ a: "x", b_id: "1", n: 2, l: ["q"] }, {}])).toEqual([{ a: "x", b_id: "1", n: 2, l: ["q"] }, { a: "", b_id: null, n: null, l: [] }]);
  });
});

describe("sample links", () => {
  it("maps short names to today's ids", async () => {
    const { samplePath, sampleLabel } = await import("@/features/sample/links");
    const ids = { worldId: "W", campaignId: "C", sessions: [{ id: "S4", number: 4 }], entities: [{ id: "E1", name: "Old Pell" }], maps: [{ id: "M1", name: "Sunken Chapel: nave" }] };
    expect(samplePath([], ids)).toBe("/w/W/c/C");
    expect(samplePath(["w", "lore", "graph"], ids)).toBe("/w/W/lore/graph");
    expect(samplePath(["c", "scenes"], ids)).toBe("/w/W/c/C/scenes");
    expect(samplePath(["s", "4", "run"], ids)).toBe("/w/W/c/C/s/S4/run");
    expect(samplePath(["e", "old-pell"], ids)).toBe("/w/W/lore/E1");
    expect(samplePath(["map", "sunken-chapel-nave"], ids)).toBe("/w/W/maps/M1");
    expect(samplePath(["play", "recaps"], ids)).toBe("/play/C/recaps");
    expect(samplePath(["e", "nobody"], ids)).toBeNull();
    // Card #473: a model link survives a reset; no request yet opens a new one.
    const withReq = { ...ids, requests: [{ id: "R2", entityId: "E1", medium: "picture" }, { id: "R1", entityId: "E1", medium: "model" }] };
    expect(samplePath(["model", "old-pell"], withReq)).toBe("/w/W/assets/models/R1");
    expect(samplePath(["picture", "old-pell"], withReq)).toBe("/w/W/assets/models/R2");
    expect(samplePath(["model", "old-pell"], ids)).toBe("/w/W/assets/models/new?entity=E1");
    expect(samplePath(["model", "nobody"], ids)).toBeNull();
    expect(sampleLabel("/sample/model/old-pell")).toBe("Sample: 3D model of old pell");
    expect(sampleLabel("/sample/s/4/run")).toBe("Sample: session 4 / run");
    expect(sampleLabel("/sample/e/old-pell")).toBe("Sample: old pell");
    expect(sampleLabel("/sample")).toBe("Sample: campaign");
    expect(sampleLabel("/sample/w")).toBe("Sample: world");
  });
});

describe("sample encounter", () => {
  it("gives every monster in Ghouls in the nave a CR", async () => {
    const { parseFoes } = await import("@/features/encounters/encounter");
    const src = (await import("node:fs")).readFileSync("src/features/sample/content.ts", "utf8");
    const foes = src.match(/name: "Ghouls in the nave"[^]*?foes: "([^"]+)"/)![1].replace(/\\n/g, "\n").replace(/@\{libid:[a-z-]+\}/g, "@lib:00000000-0000-4000-8000-000000000001");
    const groups = parseFoes(foes);
    expect(groups).toHaveLength(2);
    for (const g of groups) expect(g.cr).not.toBeNull();
    expect(groups[0].libId).toBe("00000000-0000-4000-8000-000000000001");
  });
});
