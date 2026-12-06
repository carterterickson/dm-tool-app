// DM Tool desktop app: starts the built-in database (engine) and the app server on this computer,
// then shows the app in a window. Same app as `pnpm local`, with nothing to install.
// Data lives in the app's own folder (Settings in the app shows nothing to set up).
// Env for testing: DM_TOOL_DATA (data folder), DM_TOOL_SMOKE=1 (open, check, quit with 0 or 1),
// DM_TOOL_SMOKE_SHOT (PNG path for a screenshot in smoke mode).
const { app, BrowserWindow, dialog, shell, utilityProcess, Menu } = require("electron");
const fs = require("node:fs");
const net = require("node:net");
const path = require("node:path");
const http = require("node:http");

const SMOKE = process.env.DM_TOOL_SMOKE === "1";
const RES = app.isPackaged ? path.join(process.resourcesPath, "app") : path.join(__dirname, "app");
const BUILD = JSON.parse(fs.readFileSync(path.join(RES, "build.json"), "utf8"));
const DB_PORT = Number(BUILD.dbPort);
const children = [];
let win = null;
let logStream = null;

app.setName("DM Tool");
const DATA = path.resolve(process.env.DM_TOOL_DATA ?? path.join(app.getPath("userData"), "data"));

function log(line) {
  const text = `[${new Date().toISOString()}] ${line}\n`;
  if (SMOKE) process.stdout.write(text);
  try {
    if (!logStream) {
      fs.mkdirSync(app.getPath("logs"), { recursive: true });
      logStream = fs.createWriteStream(path.join(app.getPath("logs"), "dm-tool.log"), { flags: "a" });
    }
    logStream.write(text);
  } catch {}
}

/** True when nothing on this computer is listening on the port. */
function portFree(port) {
  return new Promise((resolve) => {
    const s = net.createServer();
    s.once("error", () => resolve(false));
    s.listen(port, "127.0.0.1", () => s.close(() => resolve(true)));
  });
}

/** A free port, trying the preferred one first. */
async function pickPort(preferred) {
  if (await portFree(preferred)) return preferred;
  return new Promise((resolve, reject) => {
    const s = net.createServer();
    s.once("error", reject);
    s.listen(0, "127.0.0.1", () => {
      const { port } = s.address();
      s.close(() => resolve(port));
    });
  });
}

function start(label, modulePath, env, readyText) {
  return new Promise((resolve, reject) => {
    const child = utilityProcess.fork(modulePath, [], { env, stdio: "pipe", serviceName: `DM Tool ${label}`, cwd: path.dirname(modulePath) });
    children.push(child);
    let ready = false;
    const onData = (d) => {
      const text = d.toString();
      for (const l of text.split("\n").filter(Boolean)) log(`[${label}] ${l}`);
      if (!ready && readyText && text.includes(readyText)) {
        ready = true;
        resolve(child);
      }
    };
    child.stdout?.on("data", onData);
    child.stderr?.on("data", onData);
    child.on("exit", (code) => {
      log(`[${label}] stopped (exit ${code})`);
      if (!ready) reject(new Error(`${label} stopped before it was ready (exit ${code})`));
      else if (!quitting) fail(`The DM Tool ${label} stopped unexpectedly.`);
    });
  });
}

/** Resolves once the app server answers at all (any status). */
function waitForHttp(url, ms) {
  const until = Date.now() + ms;
  return new Promise((resolve, reject) => {
    const tryOnce = () => {
      const req = http.get(url, (res) => {
        res.resume();
        resolve(res.statusCode);
      });
      req.on("error", () => (Date.now() > until ? reject(new Error(`No answer from ${url}`)) : setTimeout(tryOnce, 300)));
      req.setTimeout(5000, () => req.destroy());
    };
    tryOnce();
  });
}

let quitting = false;
function fail(message) {
  if (quitting) return;
  quitting = true;
  log(`ERROR ${message}`);
  if (SMOKE) {
    console.error(`SMOKE FAIL ${message}`);
    app.exit(1);
    return;
  }
  dialog.showErrorBox("DM Tool", `${message}\n\nDetails are in the log:\n${path.join(app.getPath("logs"), "dm-tool.log")}`);
  app.quit();
}

function loadingPage(text) {
  const html = `<!doctype html><meta charset="utf-8"><title>DM Tool</title>
<style>html,body{height:100%;margin:0}body{display:grid;place-items:center;font:16px system-ui,sans-serif;background:#f6f0e2;color:#2b2a26}
@media (prefers-color-scheme:dark){body{background:#1f1d1a;color:#ece6d8}}
.b{text-align:center;max-width:28rem;padding:2rem}.l{width:56px;height:56px;border-radius:12px;background:#2c6a5a;color:#f6f0e2;display:grid;place-items:center;font:700 22px Georgia,serif;margin:0 auto 1rem}
p{opacity:.75;line-height:1.5}</style><div class="b"><div class="l">DM</div><h1 style="font:600 22px Georgia,serif">Starting DM Tool…</h1><p>${text}</p></div>`;
  return `data:text/html;charset=utf-8,${encodeURIComponent(html)}`;
}

async function boot() {
  fs.mkdirSync(DATA, { recursive: true });
  const firstRun = !fs.existsSync(path.join(DATA, "db"));
  win = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 380,
    minHeight: 500,
    title: "DM Tool",
    show: !SMOKE || !!process.env.DM_TOOL_SMOKE_SHOT,
    autoHideMenuBar: true,
    webPreferences: { contextIsolation: true, sandbox: true },
  });
  win.loadURL(loadingPage(firstRun ? "First start: setting up your database and loading the free SRD rules. This takes about a minute and needs the internet once." : "Opening your campaigns."));

  if (!(await portFree(DB_PORT))) {
    return fail(`Another copy of DM Tool (or \`pnpm local\`) is already running and using port ${DB_PORT}. Close it, then open DM Tool again.`);
  }
  const appPort = await pickPort(3210);
  const appUrl = `http://127.0.0.1:${appPort}`;
  const env = {
    ...process.env,
    NODE_ENV: "production",
    NEXT_TELEMETRY_DISABLED: "1",
    NEXT_PUBLIC_LOCAL_MODE: "1",
    NEXT_PUBLIC_SUPABASE_URL: `http://127.0.0.1:${DB_PORT}`,
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "local-publishable-key",
    LOCAL_DB_PORT: String(DB_PORT),
    LOCAL_APP_ORIGINS: `${appUrl},http://localhost:${appPort}`,
    DM_TOOL_DATA: DATA,
    DM_TOOL_ROOT: RES,
    PORT: String(appPort),
    HOSTNAME: "127.0.0.1",
  };
  log(`DM Tool ${BUILD.version} starting. Data: ${DATA}. App: ${appUrl}`);
  await start("engine", path.join(RES, "engine", "engine.mjs"), env, "DM Tool engine on");
  await start("app", path.join(RES, "server", "server.js"), env, "Ready");
  await waitForHttp(`${appUrl}/`, 120_000);
  log("app answered");

  // Links to other sites open in the browser; the app's own windows (the TV view) stay in the app.
  const own = (url) => url.startsWith(appUrl);
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (own(url)) return { action: "allow", overrideBrowserWindowOptions: { autoHideMenuBar: true, title: "DM Tool" } };
    if (/^https?:|^mailto:/.test(url)) shell.openExternal(url);
    return { action: "deny" };
  });
  win.webContents.on("will-navigate", (e, url) => {
    if (!own(url)) {
      e.preventDefault();
      if (/^https?:|^mailto:/.test(url)) shell.openExternal(url);
    }
  });

  if (SMOKE) return smoke(appUrl);
  await win.loadURL(`${appUrl}/worlds`);
}

async function smoke(appUrl) {
  const timer = setTimeout(() => fail("Smoke test timed out"), 240_000);
  win.webContents.on("did-fail-load", (_e, code, desc, url) => log(`load failed ${code} ${desc} ${url}`));
  await win.loadURL(`${appUrl}/worlds`);
  log("smoke: page loaded");
  const title = await win.webContents.executeJavaScript("document.title");
  const text = await win.webContents.executeJavaScript("document.body.innerText");
  const where = win.webContents.getURL();
  log(`smoke: ${where} title="${title}"`);
  if (!where.startsWith(`${appUrl}/worlds`) || !/DM Tool/.test(title) || /Application error|Something went wrong/i.test(text)) {
    return fail(`Unexpected page: ${where} "${title}"`);
  }
  // Load the sample world: proves database writes and the sample pictures on disk work.
  await win.webContents.executeJavaScript(`[...document.querySelectorAll("button")].find((b) => /Load sample world/.test(b.textContent))?.click()`);
  const until = Date.now() + 120_000;
  let loaded = false;
  while (!loaded && Date.now() < until) {
    await new Promise((r) => setTimeout(r, 1000));
    loaded = await win.webContents.executeJavaScript(`/Saltmarch/.test(document.body.innerText) && /Lanterns over Brinehold|Brinehold/.test(document.body.innerText)`).catch(() => false);
  }
  log(`smoke: sample world ${loaded ? "loaded" : "missing"} at ${win.webContents.getURL()}`);
  if (!loaded) return fail("The sample world didn't load");
  if (process.env.DM_TOOL_SMOKE_SHOT) {
    await new Promise((r) => setTimeout(r, 1500));
    fs.writeFileSync(process.env.DM_TOOL_SMOKE_SHOT, (await win.webContents.capturePage()).toPNG());
  }
  clearTimeout(timer);
  quitting = true;
  console.log(`SMOKE OK ${title} · ${win.webContents.getURL()}`);
  app.exit(0);
}

if (!app.requestSingleInstanceLock()) {
  // Another DM Tool window is open: it comes to the front instead. A smoke test must not pass here.
  if (SMOKE) console.error("SMOKE FAIL another DM Tool is already running");
  app.exit(SMOKE ? 1 : 0);
} else {
  app.on("second-instance", () => {
    if (win) {
      if (win.isMinimized()) win.restore();
      win.focus();
    }
  });
  app.whenReady().then(() => {
    if (process.platform !== "darwin") Menu.setApplicationMenu(null);
    boot().catch((e) => fail(e.message));
  });
  app.on("window-all-closed", () => app.quit());
  app.on("before-quit", () => {
    quitting = true;
    for (const c of children) c.kill();
  });
}
