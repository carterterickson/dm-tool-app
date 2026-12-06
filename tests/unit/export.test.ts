import { describe, expect, it } from "vitest";
import { exportFiles, exportName, readExport, type Dump } from "@/features/export/build";
import { entityPaths, entityToMarkdown, markdownToEntity, mentionsToWiki, slugify, wikiToMentions, type Row } from "@/features/export/markdown";
import { crc32, makeZip, readZip, text } from "@/features/export/zip";

const A = "11111111-1111-4111-8111-111111111111";
const B = "22222222-2222-4222-8222-222222222222";
const C = "33333333-3333-4333-8333-333333333333";

const rows: Row[] = [
  { id: A, type: "npc", name: "Maren Varn", summary: "Net-mender", status: "alive", tags: ["coast"], aliases: [], fields: { want: "News", pc_link: B }, body: { md: `Owes @[Tamsin](${B}) a favor.\n\n[[stat:Bandit]]\n` }, campaign_id: null, archived_at: null },
  { id: B, type: "pc", name: "Tamsin", summary: "", status: "", tags: [], aliases: ["Tam"], fields: {}, body: {}, campaign_id: "c1", archived_at: null },
  { id: C, type: "npc", name: "Maren Varn", summary: "A different Maren | with a pipe", status: "", tags: [], aliases: [], fields: {}, body: { md: "", extra: 1 }, campaign_id: null, archived_at: "2026-01-01" },
];

describe("zip", () => {
  it("crc32 matches the known value", () => {
    expect(crc32(text("The quick brown fox jumps over the lazy dog")).toString(16)).toBe("414fa339");
  });
  it("writes and reads back files, unicode names included", () => {
    const files = [
      { path: "a/b.md", data: text("héllo") },
      { path: "ü.json", data: new Uint8Array([0, 1, 2, 255]) },
    ];
    const back = readZip(makeZip(files));
    expect(back.map((f) => f.path)).toEqual(["a/b.md", "ü.json"]);
    expect([...back[1].data]).toEqual([0, 1, 2, 255]);
    expect(new TextDecoder().decode(back[0].data)).toBe("héllo");
  });
});

describe("markdown", () => {
  it("slugs and unique paths", () => {
    expect(slugify("Ysolde's Tide-Bell!")).toBe("ysolde-s-tide-bell");
    expect(slugify("Ærø")).toBe("r");
    expect(slugify("***")).toBe("untitled");
    const p = entityPaths(rows);
    expect(p.get(A)).toBe("lore/npc/maren-varn.md");
    expect(p.get(C)).toBe("lore/npc/maren-varn-2.md");
  });
  it("mentions become wikilinks and come back", () => {
    const p = entityPaths(rows);
    const wiki = mentionsToWiki(`Hi @[Tam](${B}) and @[Gone](${"9".repeat(8)}-9999-4999-8999-999999999999)`, p);
    expect(wiki).toBe("Hi [[lore/pc/tamsin|Tam]] and @[Gone](99999999-9999-4999-8999-999999999999)");
    const ids = new Map([...p].map(([id, path]) => [path.replace(/\.md$/, ""), id]));
    expect(wikiToMentions(wiki, ids)).toBe(`Hi @[Tam](${B}) and @[Gone](99999999-9999-4999-8999-999999999999)`);
    expect(wikiToMentions("[[stat:Bandit]] [[nowhere|X]]", ids)).toBe("[[stat:Bandit]] [[nowhere|X]]");
  });
  it("round-trips an entity with DM notes exactly", () => {
    const p = entityPaths(rows);
    const ids = new Map([...p].map(([id, path]) => [path.replace(/\.md$/, ""), id]));
    const secret = { md: `Is secretly @[Tamsin](${B})'s aunt.\n`, fields: { secret: "Smuggler" } };
    const md = entityToMarkdown(rows[0], secret, p);
    expect(md).toContain("[[lore/pc/tamsin|Tamsin]]");
    expect(md).toContain("dm-only");
    const back = markdownToEntity(md, ids);
    expect(back.row).toEqual(rows[0]);
    expect(back.secret).toEqual(secret);
    const plain = markdownToEntity(entityToMarkdown(rows[2], null, p), ids);
    expect(plain.row).toEqual(rows[2]);
    expect(plain.secret).toBeNull();
    const noMd = markdownToEntity(entityToMarkdown(rows[1], { fields: { hook: "x" } }, p), ids);
    expect(noMd.row).toEqual(rows[1]);
    expect(noMd.secret).toEqual({ fields: { hook: "x" } });
  });
});

describe("whole export", () => {
  it("re-reads its own zip without loss (T-13.02.03)", () => {
    const dump: Dump = {
      world: { id: "w1", name: "The Shattered Coast" },
      tables: { entities: rows, entity_secrets: [{ entity_id: A, world_id: "w1", body: { md: "Shh", fields: { secret: "x" } } }], sessions: [{ id: "s1", number: 1 }] },
      errors: ["party_notes: permission denied"],
      exportedAt: "2026-12-02T18:00:00.000Z",
    };
    const folder = exportName(dump.world.name, dump.exportedAt);
    expect(folder).toBe("The-Shattered-Coast-2026-12-02");
    const files = exportFiles(dump).map((f) => ({ ...f, path: `${folder}/${f.path}` }));
    files.push({ path: `${folder}/assets/w1/map.webp`, data: new Uint8Array([1, 2, 3]) });
    const back = readExport(readZip(makeZip(files)));
    expect(back.dump.tables).toEqual(dump.tables);
    expect(back.assets).toEqual(["assets/w1/map.webp"]);
    const byId = new Map(back.fromMarkdown.map((e) => [e.row.id, e]));
    for (const r of rows) expect(byId.get(r.id)?.row).toEqual(r);
    expect(byId.get(A)?.secret).toEqual({ md: "Shh", fields: { secret: "x" } });
    const readme = new TextDecoder().decode(files.find((f) => f.path.endsWith("README.md"))!.data);
    expect(readme).toContain("entities 3");
    expect(readme).toContain("party_notes: permission denied");
  });
});
