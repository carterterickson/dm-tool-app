// DM Tool local engine: the whole database runs inside this process (PGlite, Postgres compiled
// to WebAssembly), behind a small PostgREST-style HTTP layer and Supabase-style auth, so the app
// runs with no Supabase project, no sign-in and no hosting. Data lives in one folder on disk.
// Grew out of the QA rig. Usage: node scripts/local/engine.mjs (see scripts/local/start.mjs).
import { createServer } from "node:http";
import { generateKeyPairSync, createSign, createPrivateKey, createPublicKey, randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { PGlite, types } from "@electric-sql/pglite";
import { pg_trgm } from "@electric-sql/pglite/contrib/pg_trgm";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";

// DM_TOOL_ROOT: where supabase/ lives (the desktop app ships it next to the engine).
const ROOT = path.resolve(process.env.DM_TOOL_ROOT ?? path.join(path.dirname(fileURLToPath(import.meta.url)), "../.."));
const PORT = Number(process.env.LOCAL_DB_PORT ?? 54399);
const APP_ORIGINS = (process.env.LOCAL_APP_ORIGINS ?? "http://localhost:3000,http://127.0.0.1:3000").split(",");
const DATA = path.resolve(process.env.DM_TOOL_DATA ?? path.join(ROOT, ".dm-tool-data"));
const LOCAL_EMAIL = "dm@local.dmtool";
fs.mkdirSync(path.join(DATA, "files"), { recursive: true });

// Values come back the way PostgREST sends them: timestamps and dates as strings, numbers as numbers.
const parsers = {
  [types.TIMESTAMP]: (s) => s,
  [types.TIMESTAMPTZ]: (s) => new Date(s.replace(" ", "T").replace(/([+-]\d\d)$/, "$1:00")).toISOString(),
  [types.DATE]: (s) => s,
  [types.INT8]: (s) => Number(s),
  [types.NUMERIC]: (s) => Number(s),
};
const db = await PGlite.create({ dataDir: path.join(DATA, "db"), extensions: { pg_trgm, pgcrypto }, parsers });

// One query at a time: PGlite is a single connection, and a request's role and claims live in its transaction.
let chain = Promise.resolve();
function locked(fn) {
  const run = chain.then(fn, fn);
  chain = run.catch(() => {});
  return run;
}
const pool = { query: (sql, params) => locked(() => db.query(sql, params)) };

// ---------- schema: bootstrap, migrations, SRD ----------
async function migrate() {
  await db.exec("create schema if not exists local_meta; create table if not exists local_meta.applied (name text primary key, at timestamptz not null default now())");
  const done = new Set((await db.query("select name from local_meta.applied")).rows.map((r) => r.name));
  const files = [["bootstrap", path.join(ROOT, "supabase/local/bootstrap.sql")]];
  for (const f of fs.readdirSync(path.join(ROOT, "supabase/migrations")).sort()) if (f.endsWith(".sql")) files.push([f, path.join(ROOT, "supabase/migrations", f)]);
  let n = 0;
  for (const [name, file] of files) {
    if (done.has(name)) continue;
    await db.transaction(async (tx) => {
      await tx.exec(fs.readFileSync(file, "utf8"));
      await tx.query("insert into local_meta.applied (name) values ($1)", [name]);
    });
    n++;
  }
  if (n) console.log(`database: applied ${n} update(s)`);
  if (!done.has("srd")) await loadSrd();
}

// The SRD seed normally fetches its JSON inside Postgres (http extension). Here Node fetches it and
// the rest of the seed file runs unchanged. Offline on first start: skipped, retried next start.
async function loadSrd() {
  const sql = fs.readFileSync(path.join(ROOT, "supabase/seed/srd_2024.sql"), "utf8");
  const commit = /srd_commit constant text := '([0-9a-f]+)'/.exec(sql)[1];
  const list = /foreach f in array array\[([^\]]+)\]/.exec(sql)[1].match(/'[^']+'/g).map((x) => x.slice(1, -1));
  const base = `https://raw.githubusercontent.com/5e-bits/5e-database/${commit}/src/2024/en/5e-SRD-`;
  let bodies;
  try {
    bodies = await Promise.all(list.map(async (f) => {
      const r = await fetch(base + f + ".json");
      if (!r.ok) throw new Error(`${f}: HTTP ${r.status}`);
      return [f, await r.text()];
    }));
  } catch (e) {
    console.log(`rules library: could not download the SRD (${e.message}). It will try again next start.`);
    return;
  }
  const rest = sql.slice(sql.indexOf("end $$;") + "end $$;".length)
    .replace(/drop extension http;/, "")
    .replace(/select e\.kind, count\(\*\)[\s\S]*$/, "");
  await db.transaction(async (tx) => {
    await tx.exec("create temp table srd_raw (file text primary key, body jsonb not null)");
    for (const [f, body] of bodies) await tx.query("insert into srd_raw values ($1, $2::jsonb)", [f, body]);
    await tx.query("insert into srd_raw values ('_version', to_jsonb($1::text))", [`5e-bits/5e-database@${commit.slice(0, 12)}`]);
    await tx.exec(rest);
    await tx.query("insert into local_meta.applied (name) values ('srd')");
  });
  const { rows } = await db.query("select count(*)::int n from public.compendium_entries");
  console.log(`rules library: loaded ${rows[0].n} SRD 5.2.1 entries`);
}
await migrate();

// ---------- auth ----------
// The signing key is kept in the data folder so sessions survive a restart.
const keyFile = path.join(DATA, "signing-key.json");
if (!fs.existsSync(keyFile)) {
  const k = generateKeyPairSync("ec", { namedCurve: "P-256" }).privateKey.export({ format: "jwk" });
  fs.writeFileSync(keyFile, JSON.stringify({ kid: `local-${randomUUID()}`, jwk: k }), { mode: 0o600 });
}
const saved = JSON.parse(fs.readFileSync(keyFile, "utf8"));
const privateKey = createPrivateKey({ key: saved.jwk, format: "jwk" });
const publicKey = createPublicKey(privateKey);
const kid = saved.kid;
const jwk = { ...publicKey.export({ format: "jwk" }), alg: "ES256", kid, use: "sig", key_ops: ["verify"] };
const b64u = (b) => Buffer.from(b).toString("base64url");
function signJwt(payload) {
  const head = b64u(JSON.stringify({ alg: "ES256", typ: "JWT", kid }));
  const body = b64u(JSON.stringify(payload));
  const sig = createSign("SHA256").update(`${head}.${body}`).sign({ key: privateKey, dsaEncoding: "ieee-p1363" });
  return `${head}.${body}.${b64u(sig)}`;
}
async function userRow(id) {
  const { rows } = await pool.query("select id, email, created_at from auth.users where id = $1", [id]);
  const u = rows[0];
  return u && { id: u.id, aud: "authenticated", role: "authenticated", email: u.email, app_metadata: { provider: "email" }, user_metadata: {}, created_at: u.created_at };
}
async function sessionFor(email) {
  let { rows } = await pool.query("select id from auth.users where email = $1", [email]);
  if (!rows.length) ({ rows } = await pool.query("insert into auth.users (email, aud, role) values ($1, 'authenticated', 'authenticated') returning id", [email]));
  const user = await userRow(rows[0].id);
  const now = Math.floor(Date.now() / 1000);
  const access_token = signJwt({ sub: user.id, aud: "authenticated", role: "authenticated", email, iat: now, exp: now + 86400, session_id: randomUUID(), iss: `http://127.0.0.1:${PORT}/auth/v1` });
  return { access_token, refresh_token: `r-${user.id}`, token_type: "bearer", expires_in: 86400, expires_at: now + 86400, user };
}
function claimsOf(req) {
  const h = req.headers.authorization ?? "";
  const tok = h.startsWith("Bearer ") ? h.slice(7) : "";
  const parts = tok.split(".");
  if (parts.length !== 3) return null;
  try { const c = JSON.parse(Buffer.from(parts[1], "base64url").toString()); return c.sub ? c : null; } catch { return null; }
}

// ---------- schema metadata ----------
let FKS = [];
let COLS = {};
let FNS = {};
async function loadMeta() {
  FKS = (await pool.query(`
    select c.conname as name, t.relname as child, r.relname as parent,
      array(select attname from unnest(c.conkey) with ordinality k(n, i) join pg_attribute a on a.attrelid = c.conrelid and a.attnum = k.n order by i)::text[] as cols,
      array(select attname from unnest(c.confkey) with ordinality k(n, i) join pg_attribute a on a.attrelid = c.confrelid and a.attnum = k.n order by i)::text[] as refcols
    from pg_constraint c join pg_class t on t.oid = c.conrelid join pg_class r on r.oid = c.confrelid
    join pg_namespace n on n.oid = t.relnamespace
    where c.contype = 'f' and n.nspname = 'public'`)).rows;
  COLS = {};
  for (const r of (await pool.query(`select table_name, column_name, data_type, udt_name from information_schema.columns where table_schema = 'public'`)).rows)
    (COLS[r.table_name] ??= {})[r.column_name] = r.data_type === "ARRAY" ? `${r.udt_name.slice(1)}[]` : r.data_type === "USER-DEFINED" ? r.udt_name : r.data_type;
  FNS = {};
  for (const r of (await pool.query(`
    select p.proname, p.proretset, p.prorettype::regtype::text as rettype, coalesce(p.proargnames, '{}')::text[] as argnames,
      array(select format_type(t, null) from unnest(p.proargtypes) t)::text[] as argtypes, p.pronargs, t.typtype
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace join pg_type t on t.oid = p.prorettype
    where n.nspname = 'public'`)).rows) (FNS[r.proname] ??= []).push(r);
}

// ---------- select parsing ----------
function parseSelect(s) {
  let i = 0;
  function list() {
    const items = [];
    let tok = "";
    let depthQuote = false;
    while (i < s.length) {
      const c = s[i++];
      if (c === '"') { depthQuote = !depthQuote; continue; }
      if (!depthQuote && c === "(") { items.push(node(tok.trim(), list())); tok = ""; }
      else if (!depthQuote && c === ")") break;
      else if (!depthQuote && c === ",") { if (tok.trim()) items.push(node(tok.trim())); tok = ""; }
      else tok += c;
    }
    if (tok.trim()) items.push(node(tok.trim()));
    return items;
  }
  function node(raw, children) {
    let spread = false;
    if (raw.startsWith("...")) { spread = true; raw = raw.slice(3); }
    let alias = null;
    const m = /^([\w]+):(?!:)(.*)$/.exec(raw);
    if (m) { alias = m[1]; raw = m[2]; }
    let cast = null;
    const cm = /::(\w+)$/.exec(raw);
    if (cm) { cast = cm[1]; raw = raw.slice(0, -cm[0].length); }
    const [name, ...hints] = raw.split("!");
    let json = null;
    const jm = /^(\w+)((?:->>?\w+)+)$/.exec(name);
    if (jm) json = jm[2];
    const col = jm ? jm[1] : name;
    const inner = hints.includes("inner");
    const hint = hints.find((h) => h !== "inner" && h !== "left") ?? null;
    return { name: col, alias, cast, json, hint, inner, spread, children: children ?? null };
  }
  return list();
}

// ---------- filters ----------
function splitTop(s) {
  const out = []; let depth = 0; let tok = ""; let q = false;
  for (const c of s) {
    if (c === '"') q = !q;
    if (!q && c === "(") depth++;
    if (!q && c === ")") depth--;
    if (!q && c === "," && depth === 0) { out.push(tok); tok = ""; } else tok += c;
  }
  if (tok) out.push(tok);
  return out;
}
const unq = (v) => (v.startsWith('"') && v.endsWith('"') ? v.slice(1, -1) : v);
function listVals(v) { return splitTop(v.replace(/^\(|\)$/g, "")).map((x) => unq(x.trim())); }
function cond(col, expr, params, tableAlias = "t") {
  let neg = false;
  if (expr.startsWith("not.")) { neg = true; expr = expr.slice(4); }
  const dot = expr.indexOf(".");
  const op = expr.slice(0, dot);
  const val = expr.slice(dot + 1);
  let c = `${tableAlias}."${col}"`;
  const jm = /^(\w+)((?:->>?\w+)+)$/.exec(col);
  if (jm) c = `${tableAlias}."${jm[1]}"` + jm[2].replace(/(->>?)(\w+)/g, "$1'$2'");
  const p = (x) => { params.push(x); return `$${params.length}`; };
  let sql;
  switch (op) {
    case "eq": sql = `${c} = ${p(unq(val))}`; break;
    case "neq": sql = `${c} <> ${p(unq(val))}`; break;
    case "gt": sql = `${c} > ${p(val)}`; break;
    case "gte": sql = `${c} >= ${p(val)}`; break;
    case "lt": sql = `${c} < ${p(val)}`; break;
    case "lte": sql = `${c} <= ${p(val)}`; break;
    case "like": sql = `${c}::text like ${p(unq(val).replace(/\*/g, "%"))}`; break;
    case "ilike": sql = `${c}::text ilike ${p(unq(val).replace(/\*/g, "%"))}`; break;
    case "is": sql = `${c} is ${val === "null" ? "null" : val === "true" ? "true" : val === "false" ? "false" : "unknown"}`; break;
    case "in": sql = `${c}::text = any(${p(listVals(val))}::text[])`; break;
    case "cs": sql = val.startsWith("{") ? `${c} @> ${p(val)}` : `${c} @> ${p(val)}::jsonb`; break;
    case "cd": sql = `${c} <@ ${p(val)}`; break;
    case "ov": sql = `${c} && ${p(val.startsWith("(") ? `{${val.slice(1, -1)}}` : val)}`; break;
    case "fts": case "plfts": case "wfts": case "phfts": {
      const lang = /^\((\w+)\)/.exec(val); const q = lang ? val.slice(lang[0].length + 1) : val;
      const fn = { fts: "to_tsquery", plfts: "plainto_tsquery", wfts: "websearch_to_tsquery", phfts: "phraseto_tsquery" }[op];
      sql = `${c} @@ ${fn}(${p(q)})`; break;
    }
    default: throw new Error(`unsupported filter op ${op}`);
  }
  return neg ? `not (${sql})` : sql;
}
function logic(expr, params, and = false) {
  // "(a.eq.1,b.is.null,and(c.gt.2,d.lt.3))"
  const parts = splitTop(expr.replace(/^\(|\)$/g, ""));
  const sqls = parts.map((part) => {
    const m = /^(not\.)?(and|or)(\(.*\))$/.exec(part);
    if (m) return `${m[1] ? "not " : ""}(${logic(m[3], params, m[2] === "and")})`;
    const d = part.indexOf(".");
    return cond(part.slice(0, d), part.slice(d + 1), params);
  });
  return sqls.join(and ? " and " : " or ") || "true";
}
const RESERVED = new Set(["select", "order", "limit", "offset", "on_conflict", "columns"]);
// Filters for one level: prefix "" for the root, "campaigns." for an embed.
function whereFor(sp, prefix, params) {
  const out = [];
  for (const [k, v] of sp) {
    if (!k.startsWith(prefix)) continue;
    const rest = k.slice(prefix.length);
    if (rest.includes(".") && !/^(or|and)$/.test(rest)) continue; // deeper level
    if (RESERVED.has(rest) || rest.endsWith(".order") || rest.endsWith(".limit")) continue;
    if (rest === "or" || rest === "and") out.push(`(${logic(v, params, rest === "and")})`);
    else if (rest === "not.or" || rest === "not.and") out.push(`not (${logic(v, params, rest === "not.and")})`);
    else out.push(cond(rest, v, params));
  }
  return out;
}
function orderFor(v) {
  if (!v) return "";
  return " order by " + v.split(",").map((o) => {
    const [col, ...mods] = o.split(".");
    const dir = mods.includes("desc") ? "desc" : "asc";
    const nulls = mods.includes("nullsfirst") ? " nulls first" : mods.includes("nullslast") ? " nulls last" : dir === "desc" ? " nulls first" : " nulls last";
    const jm = /^(\w+)((?:->>?\w+)+)$/.exec(col);
    const c = jm ? `t."${jm[1]}"` + jm[2].replace(/(->>?)(\w+)/g, "$1'$2'") : `t."${col}"`;
    return `${c} ${dir}${nulls}`;
  }).join(", ");
}

// ---------- embeds ----------
function relation(parent, node) {
  const target = node.name;
  const h = node.hint;
  const cands = [];
  for (const fk of FKS) {
    if (fk.child === target && fk.parent === parent) cands.push({ fk, many: true });
    if (fk.child === parent && fk.parent === target) cands.push({ fk, many: false });
  }
  let pick = cands;
  if (h) pick = cands.filter(({ fk }) => fk.name === h || fk.cols.includes(h));
  if (!pick.length && h) {
    // hint names a column of the parent pointing at target, e.g. entities!parent_id
    pick = cands;
  }
  if (!pick.length) {
    // target might be the fk column name itself (e.g. select=owner:owner_id(...)) — not used here
    throw new Error(`no relation ${parent} -> ${target}${h ? "!" + h : ""}`);
  }
  // Ambiguity: prefer the one whose column is named after the alias.
  if (pick.length > 1 && node.alias) {
    const a = pick.filter(({ fk }) => fk.cols.some((c) => c === `${node.alias}_id`));
    if (a.length) pick = a;
  }
  return pick[0];
}
async function shape(client, table, rows, items, sp, prefix) {
  const out = rows.map(() => ({}));
  const star = items.some((it) => it.name === "*" && !it.children);
  for (let r = 0; r < rows.length; r++) {
    if (star) Object.assign(out[r], rows[r]);
    for (const it of items) {
      if (it.children || it.name === "*" || it.spread) continue;
      if (it.name === "count" && !COLS[table]?.count) { out[r][it.alias ?? "count"] = rows.length; continue; }
      let v = rows[r][it.name];
      if (it.json) {
        v = rows[r][it.name];
        for (const [, , key] of it.json.matchAll(/(->>?)(\w+)/g)) v = v == null ? null : v[key];
        const last = /(->>?)(\w+)$/.exec(it.json);
        if (last[1] === "->>" && v != null && typeof v !== "string") v = JSON.stringify(v);
        out[r][it.alias ?? last[2]] = v ?? null;
        continue;
      }
      if (it.cast === "text" && v != null && typeof v !== "string") v = typeof v === "object" ? JSON.stringify(v) : String(v);
      out[r][it.alias ?? it.name] = v;
    }
  }
  const keep = rows.map(() => true);
  for (const it of items) {
    if (!it.children) continue;
    const { fk, many } = relation(table, it);
    const key = it.alias ?? it.name;
    const ePrefix = `${prefix}${key}.`;
    const params = [];
    const localCols = many ? fk.refcols : fk.cols; // on parent rows
    const remoteCols = many ? fk.cols : fk.refcols; // on embedded rows
    const keys = [...new Set(rows.map((r) => r[localCols[0]]).filter((x) => x != null))];
    let sub = [];
    if (keys.length) {
      params.push(keys.map(String));
      const where = [`t."${remoteCols[0]}"::text = any($1::text[])`, ...whereFor(sp, ePrefix, params)];
      const lim = sp.get(`${ePrefix}limit`);
      sub = (await client.query(`select * from public."${it.name}" t where ${where.join(" and ")}${orderFor(sp.get(`${ePrefix}order`))}`, params)).rows;
      const childItems = it.children.length ? it.children : [{ name: "*" }];
      const needed = [...childItems];
      if (!childItems.some((c) => c.name === "*")) needed.push({ name: remoteCols[0], __hidden: true });
      const shaped = await shape(client, it.name, sub, childItems, sp, ePrefix);
      const filteredShaped = [];
      const filteredRaw = [];
      shaped.forEach((s, i) => { if (s !== null) { filteredShaped.push(s); filteredRaw.push(sub[i]); } });
      const groups = new Map();
      filteredRaw.forEach((raw, i) => { const k = String(raw[remoteCols[0]]); (groups.get(k) ?? groups.set(k, []).get(k)).push(filteredShaped[i]); });
      for (let r = 0; r < rows.length; r++) {
        let g = groups.get(String(rows[r][localCols[0]])) ?? [];
        if (lim) g = g.slice(0, Number(lim));
        const val = many ? g : g[0] ?? null;
        if (it.inner && (many ? g.length === 0 : val === null)) keep[r] = false;
        if (it.spread && !many && val) Object.assign(out[r], val);
        else if (!it.spread) out[r][key] = val;
      }
      continue;
    }
    for (let r = 0; r < rows.length; r++) {
      if (it.inner) keep[r] = false;
      out[r][key] = many ? [] : null;
    }
  }
  // embedded-table filters on !inner joins drop parents (handled above); also filters like "campaigns.archived_at=is.null" without inner only filter the children.
  return out.map((o, i) => (keep[i] ? o : null));
}

// ---------- request handling ----------
async function withRole(claims, fn) {
  return locked(() => db.transaction(async (tx) => {
    if (claims) {
      await tx.query("select set_config('request.jwt.claims', $1, true), set_config('role', 'authenticated', true)", [JSON.stringify(claims)]);
      await tx.query("set local role authenticated");
    } else await tx.query("set local role anon");
    return fn(tx);
  }));
}
const pgErr = (e) => ({ code: e.code ?? "PGRST000", message: e.message, details: e.detail ?? null, hint: e.hint ?? null });
function status(e) {
  if (e.code === "42501") return 403;
  if (e.code === "23505") return 409;
  if (e.code?.startsWith("23") || e.code?.startsWith("22") || e.code === "P0001") return 400;
  if (e.code === "PGRST116") return 406;
  return 400;
}

async function rest(req, res, url, body) {
  const claims = claimsOf(req);
  const table = decodeURIComponent(url.pathname.slice("/rest/v1/".length));
  const sp = url.searchParams;
  const prefer = String(req.headers.prefer ?? "");
  const one = String(req.headers.accept ?? "").includes("vnd.pgrst.object");
  const send = (code, data, extra = {}) => { res.writeHead(code, { "content-type": "application/json; charset=utf-8", ...extra }); res.end(data === undefined ? "" : JSON.stringify(data)); };

  if (table.startsWith("rpc/")) {
    const name = table.slice(4);
    const args = req.method === "GET" ? Object.fromEntries(sp) : body ?? {};
    const defs = FNS[name];
    if (!defs) return send(404, { code: "PGRST202", message: `function ${name} not found` });
    const def = defs.find((d) => Object.keys(args).every((a) => d.argnames.includes(a))) ?? defs[0];
    const params = [];
    const named = Object.entries(args).map(([k, v]) => {
      const t = def.argtypes[def.argnames.indexOf(k)] ?? "text";
      params.push(jsonish(v, t));
      return `"${k}" => $${params.length}::${t}`;
    });
    const composite = def.typtype === "c" || def.rettype === "record";
    const sql = composite || def.proretset
      ? `select ${composite ? "to_jsonb(r)" : "r"} as v from public."${name}"(${named.join(", ")}) r`
      : `select public."${name}"(${named.join(", ")}) as v`;
    try {
      const rows = await withRole(claims, async (c) => (await c.query(sql, params)).rows.map((r) => r.v));
      let data = def.proretset ? rows : rows[0] ?? null;
      if (def.proretset && sp.get("select") && composite) data = rows; // projection not needed for our pages
      if (one) data = Array.isArray(data) ? data[0] ?? null : data;
      return send(200, data);
    } catch (e) { return send(status(e), pgErr(e)); }
  }
  if (!COLS[table]) return send(404, { code: "42P01", message: `relation "public.${table}" does not exist` });

  const items = parseSelect(sp.get("select") ?? "*");
  try {
    const result = await withRole(claims, async (c) => {
      const params = [];
      const where = whereFor(sp, "", params);
      const w = where.length ? ` where ${where.join(" and ")}` : "";
      let rows;
      let total = null;
      if (req.method === "GET" || req.method === "HEAD") {
        const limit = sp.get("limit");
        const offset = sp.get("offset");
        const range = /(\d+)-(\d+)/.exec(String(req.headers.range ?? ""));
        let lim = limit ? ` limit ${Number(limit)}` : "";
        let off = offset ? ` offset ${Number(offset)}` : "";
        if (range) { off = ` offset ${Number(range[1])}`; lim = ` limit ${Number(range[2]) - Number(range[1]) + 1}`; }
        // Embedded !inner filters need the parents filtered before limit: fetch all, shape, then cut.
        const hasInner = items.some((i) => i.inner);
        rows = (await c.query(`select * from public."${table}" t${w}${orderFor(sp.get("order"))}${hasInner ? "" : lim + off}`, params)).rows;
        if (/count=(exact|planned|estimated)/.test(prefer)) total = Number((await c.query(`select count(*) from public."${table}" t${w}`, params)).rows[0].count);
        let shaped = (await shape(c, table, rows, items, sp, "")).filter((x) => x !== null);
        if (hasInner) { const o = off ? Number(off.split(" ").pop()) : 0; shaped = lim ? shaped.slice(o, o + Number(lim.split(" ").pop())) : shaped.slice(o); }
        return { rows: shaped, total };
      }
      const ret = prefer.includes("return=representation");
      if (req.method === "POST") {
        const list = Array.isArray(body) ? body : [body];
        if (!list.length) return { rows: [], total: null };
        const cols = [...new Set(list.flatMap((r) => Object.keys(r)))];
        const vals = list.map((r) => `(${cols.map((k) => { if (!(k in r)) return "default"; params.push(jsonish(r[k], COLS[table][k])); return `$${params.length}::${castOf(COLS[table][k])}`; }).join(", ")})`);
        let sql = `insert into public."${table}" as t (${cols.map((k) => `"${k}"`).join(", ")}) values ${vals.join(", ")}`;
        const conflict = sp.get("on_conflict");
        if (prefer.includes("resolution=merge-duplicates") || prefer.includes("resolution=ignore-duplicates") || conflict) {
          const target = conflict ?? (await pkOf(c, table));
          const upd = cols.filter((k) => !target.split(",").includes(k));
          sql += prefer.includes("ignore-duplicates") || !upd.length ? ` on conflict (${target}) do nothing` : ` on conflict (${target}) do update set ${upd.map((k) => `"${k}" = excluded."${k}"`).join(", ")}`;
        }
        rows = (await c.query(`${sql} returning *`, params)).rows;
        return { rows: ret ? (await shape(c, table, rows, items, sp, "")).filter(Boolean) : null, total: null, created: true };
      }
      if (req.method === "PATCH") {
        const sets = Object.entries(body ?? {}).map(([k, v]) => { params.push(jsonish(v, COLS[table][k])); return `"${k}" = $${params.length}::${castOf(COLS[table][k])}`; });
        if (!sets.length) return { rows: [], total: null };
        rows = (await c.query(`update public."${table}" t set ${sets.join(", ")}${w} returning *`, params)).rows;
        return { rows: ret ? (await shape(c, table, rows, items, sp, "")).filter(Boolean) : null, total: null };
      }
      if (req.method === "DELETE") {
        rows = (await c.query(`delete from public."${table}" t${w} returning *`, params)).rows;
        return { rows: ret ? (await shape(c, table, rows, items, sp, "")).filter(Boolean) : null, total: null };
      }
      throw Object.assign(new Error("method"), { code: "PGRST" });
    });
    const n = result.rows?.length ?? 0;
    const headers = { "content-range": `${n ? `0-${n - 1}` : "*"}/${result.total ?? "*"}` };
    if (one) {
      if (n !== 1) return send(406, { code: "PGRST116", message: "JSON object requested, multiple (or no) rows returned", details: `The result contains ${n} rows` });
      return send(200, result.rows[0], headers);
    }
    if (result.rows === null) return send(result.created ? 201 : 204, undefined, headers);
    if (req.method === "HEAD") return send(200, undefined, headers);
    return send(result.created ? 201 : 200, result.rows, headers);
  } catch (e) {
    if (!e.code) console.error(table, e);
    return send(status(e), pgErr(e));
  }
}
function castOf(t) { return t ? t.replace(/^character varying$/, "text").replace(/^timestamp with time zone$/, "timestamptz").replace(/^timestamp without time zone$/, "timestamp").replace(/^double precision$/, "float8") : "text"; }
function jsonish(v, t) {
  if (v === null || v === undefined) return null;
  if (t?.endsWith("[]") && Array.isArray(v)) return `{${v.map((x) => `"${String(x).replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`).join(",")}}`;
  if (typeof v === "object") return JSON.stringify(v);
  return v;
}
const PK = {};
async function pkOf(c, table) {
  if (PK[table]) return PK[table];
  const { rows } = await c.query(`select string_agg(a.attname, ',' order by k.i) as cols from pg_index x join pg_class t on t.oid = x.indrelid join unnest(x.indkey) with ordinality k(n, i) on true join pg_attribute a on a.attrelid = t.oid and a.attnum = k.n where x.indisprimary and t.relname = $1 and t.relnamespace = 'public'::regnamespace`, [table]);
  return (PK[table] = rows[0].cols);
}

// Storage: pictures and uploads are plain files under <data>/files/<bucket>/<path>.
function filePath(key) {
  const full = path.resolve(DATA, "files", key);
  if (!full.startsWith(path.join(DATA, "files") + path.sep)) throw Object.assign(new Error("bad path"), { code: "PGRST" });
  return full;
}
const files = {
  get(key) {
    const f = filePath(key);
    if (!fs.existsSync(f)) return null;
    const meta = fs.existsSync(f + ".type") ? fs.readFileSync(f + ".type", "utf8") : "application/octet-stream";
    return { data: fs.readFileSync(f), type: meta };
  },
  set(key, v) {
    const f = filePath(key);
    fs.mkdirSync(path.dirname(f), { recursive: true });
    fs.writeFileSync(f, v.data);
    fs.writeFileSync(f + ".type", String(v.type ?? "application/octet-stream"));
  },
  delete(key) {
    const f = filePath(key);
    fs.rmSync(f, { force: true });
    fs.rmSync(f + ".type", { force: true });
  },
};
/** The file in an upload body. supabase-js sends a Blob or File as multipart form data (the file in an
 * unnamed part), and other bodies raw, so unwrap the form before storing. */
async function uploaded(req, raw) {
  const type = String(req.headers["content-type"] ?? "");
  if (!type.startsWith("multipart/form-data")) return { data: raw, type };
  const form = await new Response(raw, { headers: { "content-type": type } }).formData();
  for (const v of form.values()) if (typeof v !== "string") return { data: Buffer.from(await v.arrayBuffer()), type: v.type || "application/octet-stream" };
  return { data: raw, type };
}

async function storage(req, res, url, raw) {
  const p = url.pathname.slice("/storage/v1/".length);
  const send = (code, data, type = "application/json") => { res.writeHead(code, { "content-type": type }); res.end(type === "application/json" ? JSON.stringify(data) : data); };
  let m;
  if ((m = /^object\/(?:sign\/|public\/|authenticated\/)?([^/]+)\/(.+)$/.exec(p)) && req.method === "GET") {
    const f = files.get(`${m[1]}/${decodeURIComponent(m[2])}`);
    return f ? send(200, f.data, f.type) : send(404, { error: "not_found", message: "Object not found" });
  }
  if ((m = /^object\/sign\/([^/]+)\/(.+)$/.exec(p)) && req.method === "POST") return send(200, { signedURL: `/object/sign/${m[1]}/${m[2]}?token=t` });
  if ((m = /^object\/sign\/([^/]+)$/.exec(p)) && req.method === "POST") {
    const b = JSON.parse(raw.toString() || "{}");
    return send(200, (b.paths ?? []).map((path) => ({ path, signedURL: `/object/sign/${m[1]}/${path}?token=t`, error: null })));
  }
  if ((m = /^object\/upload\/sign\/([^/]+)\/(.+)$/.exec(p))) {
    if (req.method === "POST") return send(200, { url: `/object/upload/sign/${m[1]}/${m[2]}?token=t`, token: "t" });
    files.set(`${m[1]}/${decodeURIComponent(m[2])}`, await uploaded(req, raw)); return send(200, { Key: `${m[1]}/${m[2]}` });
  }
  if ((m = /^object\/([^/]+)\/(.+)$/.exec(p)) && (req.method === "POST" || req.method === "PUT")) {
    files.set(`${m[1]}/${decodeURIComponent(m[2])}`, await uploaded(req, raw));
    return send(200, { Key: `${m[1]}/${m[2]}`, Id: randomUUID() });
  }
  if ((m = /^object\/([^/]+)$/.exec(p)) && req.method === "DELETE") {
    const b = JSON.parse(raw.toString() || "{}");
    for (const name of b.prefixes ?? []) files.delete(`${m[1]}/${name}`);
    return send(200, (b.prefixes ?? []).map((name) => ({ name })));
  }
  if ((m = /^object\/list\/([^/]+)$/.exec(p))) return send(200, []);
  return send(200, {});
}

const server = createServer(async (req, res) => {
  const url = new URL(req.url, `http://127.0.0.1:${PORT}`);
  // Only the app may talk to the engine: other sites open in the same browser get no CORS access,
  // and a Host check blocks DNS-rebinding tricks.
  const host = String(req.headers.host ?? "").replace(/:\d+$/, "");
  if (host !== "127.0.0.1" && host !== "localhost") { res.statusCode = 403; return res.end(); }
  const origin = req.headers.origin;
  if (origin && !APP_ORIGINS.includes(origin)) { res.statusCode = 403; return res.end(); }
  if (origin) res.setHeader("access-control-allow-origin", origin);
  res.setHeader("access-control-allow-headers", "*");
  res.setHeader("access-control-allow-methods", "*");
  res.setHeader("access-control-expose-headers", "content-range");
  if (req.method === "OPTIONS") return res.end();
  const chunks = [];
  for await (const ch of req) chunks.push(ch);
  const raw = Buffer.concat(chunks);
  let body = null;
  if (raw.length && String(req.headers["content-type"] ?? "").includes("json")) { try { body = JSON.parse(raw.toString()); } catch {} }
  const t0 = Date.now();
  try {
    // The app's server asks for the local DM's session here (never a browser: those send an Origin).
    if (url.pathname === "/__session") { if (origin) { res.statusCode = 403; return res.end(); } const s = await sessionFor(LOCAL_EMAIL); res.setHeader("content-type", "application/json"); return res.end(JSON.stringify(s)); }
    if (url.pathname === "/__reload") { await loadMeta(); return res.end("ok"); }
    if (url.pathname === "/auth/v1/.well-known/jwks.json") { res.setHeader("content-type", "application/json"); return res.end(JSON.stringify({ keys: [jwk] })); }
    if (url.pathname === "/auth/v1/user") {
      const c = claimsOf(req); const u = c && (await userRow(c.sub));
      res.writeHead(u ? 200 : 401, { "content-type": "application/json" }); return res.end(JSON.stringify(u ?? { message: "no user" }));
    }
    if (url.pathname === "/auth/v1/token") {
      const rt = body?.refresh_token ?? ""; const id = rt.startsWith("r-") ? rt.slice(2) : null;
      const u = id && (await userRow(id));
      res.setHeader("content-type", "application/json");
      return res.end(JSON.stringify(u ? await sessionFor(u.email) : await sessionFor(LOCAL_EMAIL)));
    }
    if (url.pathname === "/auth/v1/logout") { res.statusCode = 204; return res.end(); }
    if (url.pathname.startsWith("/auth/v1/")) { res.setHeader("content-type", "application/json"); return res.end("{}"); }
    if (url.pathname.startsWith("/rest/v1/")) return await rest(req, res, url, body);
    if (url.pathname.startsWith("/storage/v1/")) return await storage(req, res, url, raw);
    res.statusCode = 404; res.end("{}");
  } finally {
    if (process.env.LOG) console.log(req.method, url.pathname + url.search.slice(0, 160), res.statusCode, `${Date.now() - t0}ms`);
  }
});
await loadMeta();
server.listen(PORT, "127.0.0.1", () => console.log(`DM Tool engine on 127.0.0.1:${PORT}: ${Object.keys(COLS).length} tables, data in ${DATA}`));
