// PRB-12 PR2 (1 Dec 2026): Depth Raid is now playable in the Archipelago via the debug URL
// ?area=archipelago&depth=1. Screenshots: (1) area 1 at raid start (islands, water, lit extract),
// (2) the locked inter-area bridge/door, (3) the pause menu showing the current extract marker.
// Usage: node scripts/shot-arch-depth.mjs [outdir] [WxH]   (model: scripts/shot-deep-default.mjs)
import http from "node:http";
import { readFile, mkdir } from "node:fs/promises";
import { createRequire } from "node:module";
import { resolve, extname, sep, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const outDir = resolve(process.argv[2] || "/workspace/prp-arch-depth-pr2-shots");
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

// Boots a Depth Raid in the Archipelago (?area=archipelago&depth=1), drops the once-only BIT
// intro immediately (not the subject of these shots) and disarms enemies so the capture is
// deterministic, same technique as scripts/shot-deep-default.mjs.
async function bootArchDepthRaid(w, h) {
  const page = await newPage(w, h);
  const qs = new URLSearchParams({ seed: "arch-depth-shot", area: "archipelago", depth: "1", q: "high", debug: "1" });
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
  await page.waitForFunction(() => window.__polyforkPreview?.stats?.ready, {timeout:30000});
  return page;
}

// (1) Area 1 at raid start: islands, water, the lit extraction beam.
async function shotArea1(w, h, page) {
  await page.evaluate(() => {const e=window.__NR.round().level.depthExits[0];window.__NR.teleport(e.x-e.dir.x*8,e.z-e.dir.z*8);});
  await settle(400);
  await shot(page, "01-area1-islands-lit-extract", w, h);
}

// (2) The locked inter-area bridge/door between area 1 and area 2.
async function shotLockedBridge(w, h, page) {
  await page.evaluate(async () => {
    const depthRaid = await import("./depth-raid.js");
    const r = window.__NR.round();
    const door = depthRaid.depthDoor(r.level, 1);
    window.__NR.teleport(door.x, door.z + 1.6);
  });
  await settle(400);
  await shot(page, "02-locked-inter-area-bridge-door", w, h);
}

// (3) Pause menu: #pause-map shows the current area's extraction as a lit marker.
async function shotPauseMap(w, h, page) {
  await page.evaluate(() => window.__NR.openSettings());
  await settle(200);
  await page.waitForSelector("#pause-map .map-extract");
  await shot(page, "03-pause-map-extraction-lit", w, h);
  await page.evaluate(() => window.__NR.closeSettings());
}

// Inner island: the existing military architecture dominates the shoreline.
async function shotArea3(w,h,page){
  await page.evaluate(()=>{
    const r=window.__NR.round();
    for(const d of r.level.doors.filter(d=>d.depth))d.locked=false;
    const room=r.level.rooms.find(f=>f.depthArea===3);
    const landmark=window.__polyforkPreview.stats.militaryLandmarks.find(p=>r.level.floors.filter(f=>!f.dir)[p.islandIndex]?.depthArea===3);
    window.__NR.teleport(landmark?Math.max(room.x-room.w/2+3,Math.min(room.x+room.w/2-3,landmark.center.x)):room.x,
      landmark?Math.max(room.z-room.d/2+3,Math.min(room.z+room.d/2-3,landmark.center.z)):room.z);
  });
  await settle(400);await shot(page,'04-area3-military-remnants',w,h);
}

try {
  for (const [w, h] of SIZES) {
    const page=await bootArchDepthRaid(w,h);
    await shotArea1(w,h,page);
    await shotPauseMap(w,h,page);
    await shotLockedBridge(w,h,page);
    await shotArea3(w,h,page);
    await page.close();
  }
} finally { await browser.close(); server.close(); }
if (errors.length) throw new Error(JSON.stringify(errors));
console.log(`shot-arch-depth: ok (screenshots in ${outDir})`);
