const { app, BrowserWindow, ipcMain, protocol } = require("electron");
const { readFile, access } = require("node:fs/promises");
const { mkdtempSync } = require("node:fs");
const { tmpdir } = require("node:os");
const path = require("node:path");
const { fetchGame, gameCachePath, loadGame } = require("./movie.cjs");
const { startLocalService } = require("./local-service.cjs");

const root = path.resolve(__dirname, "../..");
const build = path.join(root, ".build");
const ruffle = path.join(build, "ruffle/web/packages/selfhosted/dist");
const appURL = "coc1://player/";
const packaged = root === path.join(process.resourcesPath, "app");
const smoke = !packaged && app.commandLine.hasSwitch("fixture-smoke-test");
let failFirstDownload = smoke && app.commandLine.hasSwitch("retry-download");
const onlineSmoke = !packaged && app.commandLine.hasSwitch("online-smoke-test");
const cachedSmoke = onlineSmoke && app.commandLine.hasSwitch("cached-swf");
const check = app.commandLine.hasSwitch("check-installation");
let localService;
if (smoke || onlineSmoke || check) app.setPath("userData", mkdtempSync(path.join(tmpdir(), "coc1-smoke-")));
const files = new Map([
  ["/", "index.html"],
  ["/shell.css", "shell.css"],
  ["/renderer.mjs", "renderer.mjs"],
  ["/text-session.mjs", "text-session.mjs"]
]);
let pendingGame;

function getGame() {
  if (!pendingGame) {
    pendingGame = loadGame(gameCachePath(app.getPath("userData"))).finally(() => { pendingGame = null; });
  }
  return pendingGame;
}
const mime = {
  ".html": "text/html",
  ".css": "text/css",
  ".js": "text/javascript",
  ".mjs": "text/javascript",
  ".wasm": "application/wasm"
};

protocol.registerSchemesAsPrivileged([{
  scheme: "coc1",
  privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true }
}]);

function staticPath(urlPath) {
  if (files.has(urlPath)) return path.join(__dirname, files.get(urlPath));
  if (urlPath === "/translator.bundle.js") return path.join(build, "translator", "translator.bundle.js");
  if (/^\/ruffle\/[a-zA-Z0-9._-]+\.(js|wasm)$/.test(urlPath)) {
    return path.join(ruffle, path.posix.basename(urlPath));
  }
  return null;
}

async function handleRequest(request) {
  const url = new URL(request.url);
  if (request.method !== "GET" || url.host !== "player") return new Response(null, { status: 404 });
  if (url.pathname === "/movie.swf") {
    try {
      if (failFirstDownload) {
        failFirstDownload = false;
        throw new Error("The connection to Fenoxo was interrupted while downloading the game.");
      }
      const bytes = smoke ? await readFile(path.join(build, "fixture", "BridgeFixture.swf"))
        : cachedSmoke ? await readFile(path.join(build, "online", "verified.swf"))
        : onlineSmoke ? await fetchGame() : await getGame();
      return new Response(bytes, {
        headers: { "Content-Type": "application/x-shockwave-flash" }
      });
    } catch (error) {
      console.error("Could not load the verified Fenoxo SWF:", error.message, error.cause?.code || "");
      return new Response(error.message, {
        status: 502, headers: { "Content-Type": "text/plain; charset=utf-8" }
      });
    }
  }
  const file = staticPath(url.pathname);
  if (!file) return new Response(null, { status: 404 });
  try {
    return new Response(await readFile(file), {
      headers: { "Content-Type": mime[path.extname(file)], "X-Content-Type-Options": "nosniff" }
    });
  } catch {
    return new Response(null, { status: 404 });
  }
}

async function start() {
  await access(path.join(ruffle, "ruffle.js")).catch(() => {
    throw new Error("The modified Ruffle bundle is missing. Run scripts/build-ruffle.sh.");
  });
  protocol.handle("coc1", handleRequest);
  if (!smoke && !onlineSmoke) {
    localService = await startLocalService(app.getPath("userData"), packaged ? process.resourcesPath : null);
  }
  if (check) {
    if (!localService) throw new Error("The bundled credential service did not start.");
    const health = await fetch(localService.info.baseURL + "/v1/health", {
      headers: { "X-VNRevival-Token": localService.info.token },
      signal: AbortSignal.timeout(5000)
    });
    if (!health.ok) throw new Error("The bundled credential service failed its health check.");
    await access(path.join(build, "translator", "translator.bundle.js"));
    console.log("Ruffle, translation bundle, and authenticated credential service are present.");
    app.quit();
    return;
  }
  const window = new BrowserWindow({
    width: 1180,
    height: 820,
    show: !smoke && !onlineSmoke,
    webPreferences: {
      sandbox: true, contextIsolation: true, nodeIntegration: false,
      backgroundThrottling: !smoke && !onlineSmoke, preload: path.join(__dirname, "preload.cjs")
    }
  });
  ipcMain.on("translator-local-service", event => {
    const sender = event.senderFrame;
    event.returnValue = event.sender === window.webContents && sender === window.webContents.mainFrame
      && sender.url === appURL ? localService?.info ?? null : null;
  });
  if (smoke || onlineSmoke) {
    window.webContents.session.webRequest.onBeforeRequest(
      { urls: ["http://*/*", "https://*/*"] }, (_details, callback) => callback({ cancel: true })
    );
  }
  if (onlineSmoke) {
    window.webContents.on("console-message", event => {
      const diagnostic = event.message?.match(/\b(?:TypeError|ReferenceError|SecurityError|VerifyError|ArgumentError|RangeError|Error #\d+|panicked at)\b/g);
      if (diagnostic) console.log("Ruffle diagnostic:", [...new Set(diagnostic)].join(", "));
    });
  }
  window.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  window.webContents.on("will-navigate", (event, url) => {
    if ((event.url ?? url) !== appURL) event.preventDefault();
  });
  await window.loadURL(appURL);
  if (smoke || onlineSmoke) {
    const tests = require("../../tests/native-smoke.cjs");
    if (smoke && app.commandLine.hasSwitch("retry-download")) await tests.retryDownload(window.webContents);
    await (smoke ? tests.run(window.webContents) : tests.runOnline(window.webContents));
    app.quit();
  }
}

app.whenReady().then(start).catch(error => {
  console.error(error.message);
  localService?.stop();
  app.exit(1);
});
app.on("before-quit", () => localService?.stop());
app.on("window-all-closed", () => app.quit());
