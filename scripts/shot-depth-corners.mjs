// PRB-11: before/after screenshots of the Depth Raid bunker wall-corner fix (renderWalls()).
// Not a pixel assertion -- nodspel/tests/depth-wall-corners.test.mjs is the regression check.
// Usage: node scripts/shot-depth-corners.mjs [outdir] [WxH]   (model: scripts/shot-deep-default.mjs)
import http from "node:http";
import { readFile, mkdir } from "node:fs/promises";
import { createRequire } from "node:module";
import { resolve, extname, sep, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const outDir = resolve(process.argv[2] || "/workspace/prp-wall-corners-shots");
const require = createRequire("/workspace/pptr/package.json");
let puppeteer;
try { puppeteer = require("puppeteer"); }
catch { puppeteer = require("puppeteer-core"); }

const types = { ".html": "text/html", ".js": "application/javascript", ".mjs": "application/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".webp": "image/webp", ".png": "image/png", ".glb": "model/gltf-binary", ".ogg": "audio/ogg", ".m4a": "audio/mp4", ".woff2": "font/woff2", ".webmanifest": "application/manifest+json" };
// Notch phone in landscape (iPhone 14-class): left/right 47 px, bottom home indicator 21 px.
const INSETS = { left: 47, right: 47, top: 0, bottom: 21 };
const sizeArg = process.argv[3] ? process.argv[3].match(/^(\d+)x(\d+)$/) : null;
if (process.argv[3] && !sizeArg) throw new Error("Expected size WxH");
const SIZES = sizeArg ? [[Number(sizeArg[1]), Number(sizeArg[2])]] : [[844, 390], [932, 430], [667, 375]];

const server = http.createServer(async (req, res) => {
  const p = decodeURIComponent(new URL(req.url, "http://x").pathname);
  const target = resolve(root, "." + (p.endsWith("/") ? p + "index.html" : p));
  if (!target.startsWith(root + sep)) { res.writeHead(403); res.end(); return; }
  try {
    let body = await readFile(target);
    const ext = extname(target);
    if (ext === ".css" || ext === ".html") {
      body = String(body).replace(/env\(\s*safe-area-inset-(left|right|top|bottom)\s*(?:,[^()]*(?:\([^()]*\))?[^()]*)?\)/g, (_, s) => INSETS[s] + "px");
    }
    res.writeHead(200, { "Content-Type": types[ext] ?? "application/octet-stream", "Cache-Control": "no-store" });
    res.end(body);
  } catch { res.writeHead(404); res.end("Not found"); }
});
await new Promise(r => server.listen(0, "127.0.0.1", r));
const BASE = "http://127.0.0.1:" + server.address().port;
await mkdir(outDir, { recursive: true });

const settle = ms => new Promise(r => setTimeout(r, ms));
const browser = await puppeteer.launch({ headless: "new", args: ["--no-sandbox", "--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const errors = [];

async function newPage(w, h) {
  const page = await browser.newPage();
  page.on("pageerror", e => errors.push(String(e)));
  page.on("console", m => { if (m.type() === "error") errors.push(m.text()); });
  await page.setViewport({ width: w, height: h, isMobile: true, hasTouch: true, isLandscape: true, deviceScaleFactor: 1 });
  return page;
}
const shot = async (page, name, w, h) => {
  // headless Chrome throttles rAF between evaluates: let a few frames render before shooting.
  await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(r)))));
  await settle(300);
  await page.screenshot({ path: `${outDir}/${name}-${w}x${h}.png` });
  console.log("shot", name, `${w}x${h}`);
};

// Seed "layout" room 0 (Control Room, 13x12 at origin): east door south jamb and the SW room
// corner both read as the badly-joined geometry in Robert's playtest screenshot (CLEAR room,
// 5/5 bag, doorway next to the player).
const SPOTS = {
  "door-jamb": { x: 5.35, z: -1.15 },
  "room-corner": { x: -5.6, z: -5.2 },
};

async function bootDepthRaid(w, h) {
  const page = await newPage(w, h);
  const qs = new URLSearchParams({ seed: "layout", area: "bunker", debug: "1", q: "high" });
  await page.goto(`${BASE}/nodspel/?${qs}`, { waitUntil: "load", timeout: 60000 });
  await page.waitForSelector("#tutorial-start", { visible: true, timeout: 25000 });
  await page.waitForFunction(() => !document.getElementById("boot-loader"), { timeout: 25000 });
  await page.click("#tutorial-start");
  await page.waitForFunction(() => !!window.__NR?.round?.()?.depth, { timeout: 30000 });
  await page.evaluate(() => {
    window.__NR.depthDismissIntro?.();
    window.__NR.setRoomClearsEnabled?.(false);
    const r = window.__NR.round(); r.health = 100000;
    for (const e of r.level.enemies ?? []) { e.sleeping = true; e.aggro = false; }
  });
  return page;
}

async function shotSpot(w, h, name, spot) {
  const page = await bootDepthRaid(w, h);
  await page.evaluate(({ x, z }) => window.__NR.teleport(x, z), spot);
  await settle(500);
  await shot(page, `after-${name}`, w, h);
  await page.close();
}

try {
  for (const [w, h] of SIZES) {
    for (const [name, spot] of Object.entries(SPOTS)) await shotSpot(w, h, name, spot);
  }
} finally { await browser.close(); server.close(); }
if (errors.length) throw new Error(JSON.stringify(errors));
console.log(`shot-depth-corners: ok (screenshots in ${outDir})`);
