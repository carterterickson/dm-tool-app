"use client";

import type { SupabaseClient } from "@supabase/supabase-js";
import { useState } from "react";
import { button } from "@/components/ui/styles";
import { browserClient } from "@/lib/supabase/browser";
import { CAMPAIGN_TABLES, OWNER_TABLES, WORLD_TABLES, exportFiles, exportName, type Dump } from "./build";
import { makeZip, type ZipFile } from "./zip";

type Rows = Record<string, unknown>[];
const PAGE = 1000;

/** Reads every page of a query (PostgREST caps a response at 1000 rows). */
async function all(q: (from: number, to: number) => PromiseLike<{ data: Rows | null; error: { message: string } | null }>): Promise<Rows> {
  const out: Rows = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await q(from, from + PAGE - 1);
    if (error) throw new Error(error.message);
    out.push(...(data ?? []));
    if (!data || data.length < PAGE) return out;
  }
}

async function loadDump(worldId: string, say: (s: string) => void): Promise<{ dump: Dump; assets: ZipFile[] }> {
  const sb = browserClient() as unknown as SupabaseClient;
  const errors: string[] = [];
  const tables: Record<string, Rows> = {};
  const { data: world, error } = await sb.from("worlds").select("*").eq("id", worldId).single();
  if (error || !world) throw new Error(error?.message ?? "World not found");
  const read = async (table: string, run: () => Promise<Rows>) => {
    say(`Reading ${table.replace(/_/g, " ")}…`);
    try {
      tables[table] = await run();
    } catch (e) {
      tables[table] = [];
      errors.push(`${table}: ${e instanceof Error ? e.message : "couldn't read"}`);
    }
  };
  for (const { table, by } of WORLD_TABLES) await read(table, () => all((a, b) => sb.from(table).select("*").eq(by, worldId).range(a, b)));
  const campaignIds = (tables.campaigns ?? []).map((c) => String(c.id));
  for (const table of CAMPAIGN_TABLES) {
    await read(table, () => (campaignIds.length ? all((a, b) => sb.from(table).select("*").in("campaign_id", campaignIds).range(a, b)) : Promise.resolve([])));
  }
  const { data: me } = await sb.auth.getUser();
  for (const table of OWNER_TABLES) {
    await read(table, () => (me.user ? all((a, b) => sb.from(table).select("*").eq("owner_id", me.user!.id).range(a, b)) : Promise.resolve([])));
  }

  // Uploaded files, fetched through short-lived signed links.
  const paths = (tables.assets ?? []).flatMap((a) => [a.path, a.thumb_path]).filter((p): p is string => typeof p === "string" && p.length > 0);
  const assets: ZipFile[] = [];
  for (let i = 0; i < paths.length; i += 50) {
    const batch = paths.slice(i, i + 50);
    say(`Downloading files ${i + 1}–${i + batch.length} of ${paths.length}…`);
    const { data: signed, error: signError } = await sb.storage.from("assets").createSignedUrls(batch, 600);
    if (signError) {
      errors.push(`assets: ${signError.message}`);
      continue;
    }
    for (const s of signed ?? []) {
      if (!s.signedUrl || !s.path) {
        errors.push(`file ${s.path ?? "?"}: ${s.error ?? "no link"}`);
        continue;
      }
      try {
        const res = await fetch(s.signedUrl);
        if (!res.ok) throw new Error(String(res.status));
        assets.push({ path: `assets/${s.path}`, data: new Uint8Array(await res.arrayBuffer()) });
      } catch (e) {
        errors.push(`file ${s.path}: ${e instanceof Error ? e.message : "download failed"}`);
      }
    }
  }
  return { dump: { world: world as Dump["world"], tables, errors, exportedAt: new Date().toISOString() }, assets };
}

function download(bytes: Uint8Array, name: string) {
  const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: "application/zip" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = `${name}.zip`;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

const mb = (n: number) => (n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`);

/** One click: everything in this world as a zip of Markdown, JSON and files (F-13.02). Built in the browser. */
export function ExportButton({ worldId, sample }: { worldId: string; sample?: Dump }) {
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<{ files: number; entries: number; size: number; errors: string[] } | null>(null);

  const run = async () => {
    setBusy(true);
    setDone(null);
    try {
      const { dump, assets } = sample ? { dump: { ...sample, exportedAt: new Date().toISOString() }, assets: [] } : await loadDump(worldId, setStatus);
      setStatus("Packing the zip…");
      const folder = exportName(dump.world.name, dump.exportedAt);
      const files = [...exportFiles(dump), ...assets].map((f) => ({ ...f, path: `${folder}/${f.path}` }));
      const zip = makeZip(files);
      download(zip, folder);
      setDone({ files: files.length, entries: dump.tables.entities?.length ?? 0, size: zip.length, errors: dump.errors });
      setStatus("");
    } catch (e) {
      setStatus(e instanceof Error ? `Export failed: ${e.message}` : "Export failed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-3">
      <button type="button" className={`${button} self-start`} onClick={run} disabled={busy}>
        {busy ? "Exporting…" : "Download everything (.zip)"}
      </button>
      {status && (
        <p role="status" className="text-sm text-muted">
          {status}
        </p>
      )}
      {done && (
        <div role="status" className="flex flex-col gap-1 rounded-md border border-border bg-surface p-3 text-sm">
          <p className="text-good">
            Downloaded {done.entries} entries in {done.files} files ({mb(done.size)}).
          </p>
          {done.errors.length > 0 && <p className="text-warn">Left out: {done.errors.join("; ")}</p>}
        </div>
      )}
    </div>
  );
}
