// PRB-9 (28 Nov 2026): Depth Raid is now the default Bunker raid. Screenshots: (1) Raid
// Preparation with the RAID button and no mode picker, (2) area 1 at raid start showing the lit
// extraction beam plus the once-only BIT intro card, (3) the pause menu minimap showing the lit
// extraction marker, (4) area 3 start (debug jump) showing the harder roster.
// Usage: node scripts/shot-deep-default.mjs [outdir] [WxH]   (model: scripts/shot-depth-no-prompt.mjs)
import http from "node:http";
import { readFile, mkdir } from "node:fs/promises";
import { createRequire } from "node:module";
import { resolve, extname, sep, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const outDir = resolve(process.argv[2] || "/workspace/prp-deep-default-shots");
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

// (1) Raid Preparation: post-FTUE Bunker, RAID button, no NODE/DEPTH mode picker.
async function shotPrep(w, h) {
  const page = await newPage(w, h);
  await page.goto(`${BASE}/index.html`, { waitUntil: "load", timeout: 60000 });
  await page.waitForFunction(() => window.A, { timeout: 25000 });
  await page.evaluate(() => {
    document.getElementById("splash")?.click();
    S.introSeen = true; S.beat = PROG.beats.length - 1;
    S.modules = { rebirth_core: 3, fabricator: 1, bit_bay: 1, storage: 1 };
    S.roomUnlocks = { fabricator: true, storage: true, bit_bay: true };
    S.baseState = "core_habitable"; S.area = "bunker";
    refresh(); A.go("prep");
  });
  await settle(900);
  await shot(page, "01-prep-raid-button-no-picker", w, h);
  await page.close();
}

async function bootDepthRaid(w, h, { freezeOnIntro = false } = {}) {
  const page = await newPage(w, h);
  if (freezeOnIntro) {
    // Headless level generation (ground mesh, etc.) can eat real wall-clock seconds between the
    // depth-intro BIT card appearing and this script regaining control -- long enough for its
    // real-time duration to elapse and the next queued card (FTUE hint / fuel-drum first-sight)
    // to take over before a screenshot. Freeze Date.now() (the game clock derives from it) the
    // instant the depth-intro card appears, same technique as scripts/shot-ftue-hints.mjs.
    await page.evaluateOnNewDocument(() => {
      window.__realNow = Date.now;
      window.__depthIntroFrozen = false;
      const tryFreeze = () => {
        const el = document.querySelector(".bit-card");
        if (el && !el.hidden && el.textContent.includes("Exit's always lit")) {
          const t = window.__realNow(); Date.now = () => t;
          window.__depthIntroFrozen = true;
          return true;
        }
        return false;
      };
      const start = () => {
        if (tryFreeze()) return;
        new MutationObserver((_, obs) => { if (tryFreeze()) obs.disconnect(); })
          .observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["hidden", "class"] });
      };
      if (document.body) start(); else document.addEventListener("DOMContentLoaded", start);
    });
  }
  const qs = new URLSearchParams({ seed: "deep-default-shot", area: "bunker", q: "high", debug: "1" });
  await page.goto(`${BASE}/nodspel/?${qs}`, { waitUntil: "load", timeout: 60000 });
  await page.waitForSelector("#tutorial-start", { visible: true, timeout: 25000 });
  await page.waitForFunction(() => !document.getElementById("boot-loader"), { timeout: 25000 });
  await page.click("#tutorial-start");
  await page.waitForFunction(() => !!window.__NR?.round?.()?.depth, { timeout: 30000 });
  if (freezeOnIntro) await page.waitForFunction(() => window.__depthIntroFrozen === true, { timeout: 15000 }).catch(() => {});
  await page.evaluate(() => {
    window.__NR.setRoomClearsEnabled?.(false);
    const r = window.__NR.round(); r.health = 100000;
    for (const e of r.level.enemies ?? []) { e.sleeping = true; e.aggro = false; }
  });
  return page;
}

// (2) Area 1 raid start: the lit extraction beam plus the once-only BIT intro dry line.
// (3) Pause menu: #pause-map shows the current area's extraction as a lit marker.
async function shotArea1AndPauseMap(w, h) {
  const page = await bootDepthRaid(w, h, { freezeOnIntro: true });
  await shot(page, "02-area1-lit-beam-bit-intro", w, h);
  await page.evaluate(() => { Date.now = window.__realNow; window.__NR.depthDismissIntro?.(); window.__NR.openSettings(); });
  await settle(200);
  await shot(page, "03-pause-map-extraction-lit", w, h);
  await page.evaluate(() => window.__NR.closeSettings());
  await page.close();
}

// (4) Area 3 start (debug jump): the harder roster, already baked into the stitched level by
// generateDepthLevel's applyDepthAreaScale -- enterArea only switches the active zone/exit and
// wakes that area's enemies, the same transition a real door-walk triggers.
async function shotArea3(w, h) {
  const page = await bootDepthRaid(w, h);
  await page.evaluate(() => window.__NR.depthDismissIntro?.());
  await page.evaluate(async () => {
    const depthRaid = await import("./depth-raid.js");
    const r = window.__NR.round();
    depthRaid.enterArea(r, Date.now(), 3);
    const start = r.level.depthStarts.find(s => s.depthArea === 3);
    window.__NR.teleport(start.x, start.z);
    for (const e of r.level.enemies ?? []) if (e.depthArea === 3) e.aggro = false;
  });
  await settle(700);
  await shot(page, "04-area3-harder-roster", w, h);
  await page.close();
}

try {
  for (const [w, h] of SIZES) {
    await shotPrep(w, h);
    await shotArea1AndPauseMap(w, h);
    await shotArea3(w, h);
  }
} finally { await browser.close(); server.close(); }
if (errors.length) throw new Error(JSON.stringify(errors));
console.log(`shot-deep-default: ok (screenshots in ${outDir})`);
