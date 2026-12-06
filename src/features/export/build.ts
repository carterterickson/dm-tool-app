// Puts a world's export together (F-13.02). Pure: the loader fetches, this lays out the files.

import { README, entityPaths, entityToMarkdown, markdownToEntity, type Body, type Row } from "./markdown";
import { text, type ZipFile } from "./zip";

export type Dump = {
  world: Record<string, unknown> & { id: string; name: string };
  /** Table name → rows, exactly as the database returned them. */
  tables: Record<string, Record<string, unknown>[]>;
  errors: string[];
  exportedAt: string;
};

/** Tables read per world. "by" is the column that scopes them. */
export const WORLD_TABLES = [
  { table: "campaigns", by: "world_id" },
  { table: "entities", by: "world_id" },
  { table: "entity_secrets", by: "world_id" },
  { table: "entity_links", by: "world_id" },
  { table: "relationships", by: "world_id" },
  { table: "review_cards", by: "world_id" },
  { table: "assets", by: "world_id" },
  { table: "asset_links", by: "world_id" },
  { table: "maps", by: "world_id" },
  { table: "map_states", by: "world_id" },
  { table: "handouts", by: "world_id" },
] as const;

export const CAMPAIGN_TABLES = [
  "sessions",
  "session_events",
  "appearances",
  "entity_campaign_state",
  "combats",
  "campaign_members",
  "pc_players",
  "pc_sheets",
  "party_notes",
  "handout_reveals",
] as const;

export const OWNER_TABLES = ["content_sources", "compendium_entries"] as const;

/** Every file in the zip except the uploaded assets. */
export function exportFiles(dump: Dump): ZipFile[] {
  const entities = (dump.tables.entities ?? []) as Row[];
  const secrets = new Map(((dump.tables.entity_secrets ?? []) as { entity_id: string; body: Body }[]).map((s) => [s.entity_id, s.body]));
  const paths = entityPaths(entities);
  const files: ZipFile[] = [];
  for (const e of entities) files.push({ path: paths.get(e.id)!, data: text(entityToMarkdown(e, secrets.get(e.id), paths)) });
  const counts = Object.fromEntries(Object.entries(dump.tables).map(([t, rows]) => [t, rows.length]));
  files.push({ path: "world.json", data: text(JSON.stringify({ format: "dm-tool-export", version: 1, exportedAt: dump.exportedAt, world: dump.world, tables: dump.tables, errors: dump.errors }, null, 2)) });
  files.push({ path: "README.md", data: text(README(dump.world.name, dump.exportedAt.slice(0, 10), counts, dump.errors)) });
  return files;
}

/** Folder name and file name for the download. */
export function exportName(worldName: string, iso: string): string {
  return `${worldName.replace(/[^\w\- ]+/g, "").trim().replace(/\s+/g, "-") || "world"}-${iso.slice(0, 10)}`;
}

const dec = new TextDecoder();

/**
 * Reads an export back (T-13.02.03). Returns world.json's tables and the entities rebuilt from the
 * Markdown files, so a test can check the two agree.
 */
export function readExport(files: ZipFile[]): { dump: Dump; fromMarkdown: { row: Row; secret: Body | null }[]; assets: string[] } {
  const byPath = new Map(files.map((f) => [f.path.replace(/^[^/]+\/(?=(lore|assets)\/|world\.json|README\.md)/, ""), f]));
  const json = byPath.get("world.json");
  if (!json) throw new Error("world.json is missing");
  const parsed = JSON.parse(dec.decode(json.data)) as Dump & { format: string };
  if (parsed.format !== "dm-tool-export") throw new Error("Not a DM Tool export");
  const entities = (parsed.tables.entities ?? []) as Row[];
  const ids = new Map([...entityPaths(entities)].map(([id, p]) => [p.replace(/\.md$/, ""), id]));
  const fromMarkdown = [...byPath]
    .filter(([p]) => p.startsWith("lore/") && p.endsWith(".md"))
    .map(([, f]) => markdownToEntity(dec.decode(f.data), ids));
  return {
    dump: { world: parsed.world, tables: parsed.tables, errors: parsed.errors ?? [], exportedAt: parsed.exportedAt },
    fromMarkdown,
    assets: [...byPath.keys()].filter((p) => p.startsWith("assets/")),
  };
}
