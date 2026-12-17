// DEAD AIR (docs/dead-air.md): phone-sized captures of the authored raid -- the deterministic test entry point is
// nodspel/?mode=deadair&seed=<seed>&debug=1. Shots: approach, Workshop (generator), Relay Hall (turret + patrols +
// drums), Radio Room (the recording), the objective after pickup and the result after extraction.
// Usage: node scripts/shot-dead-air.mjs [outdir] [WxH]
//   PPTR_DIR=<dir with puppeteer installed> (default /workspace/pptr), CHROME=<chrome binary> (optional)
import http from "node:http";
import { readFile, mkdir } from "node:fs/promises";
import { createRequire } from "node:module";
import { resolve, extname, sep, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const outDir = resolve(process.argv[2] || "/workspace/prp-dead-air-shots");
const require = createRequire(join(process.env.PPTR_DIR || "/workspace/pptr", "package.json"));
let puppeteer;
try { puppeteer = require("puppeteer"); } catch { puppeteer = require("puppeteer-core"); }
const types = { ".html": "text/html", ".js": "application/javascript", ".mjs": "application/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".webp": "image/webp", ".png": "image/png", ".jpg": "image/jpeg", ".glb": "model/gltf-binary", ".m4a": "audio/mp4", ".ogg": "audio/ogg" };
const INSETS = { left: 47, right: 47, top: 0, bottom: 21 };
const sizeArg = process.argv[3] ? process.argv[3].match(/^(\d+)x(\d+)$/) : null;
const SIZES = sizeArg ? [[Number(sizeArg[1]), Number(sizeArg[2])]] : [[844, 390], [667, 375]];

const server = http.createServer(async (req, res) => {
  const p = decodeURIComponent(new URL(req.url, "http://x").pathname);
  const target = resolve(root, "." + (p.endsWith("/") ? p + "index.html" : p));
  if (!target.startsWith(root + sep)) { res.writeHead(403); res.end(); return; }
  try {
    let body = await readFile(target);
    const ext = extname(target);
    if (ext === ".css" || ext === ".html") body = String(body).replace(/env\(\s*safe-area-inset-(left|right|top|bottom)\s*(?:,[^()]*(?:\([^()]*\))?[^()]*)?\)/g, (_, s) => INSETS[s] + "px");
    res.writeHead(200, { "Content-Type": types[ext] ?? "application/octet-stream", "Cache-Control": "no-store" });
    res.end(body);
  } catch { res.writeHead(404); res.end("Not found"); }
});
await new Promise(r => server.listen(0, "127.0.0.1", r));
const BASE = "http://127.0.0.1:" + server.address().port;
await mkdir(outDir, { recursive: true });
const settle = ms => new Promise(r => setTimeout(r, ms));
const browser = await puppeteer.launch({ headless: "new", ...(process.env.CHROME ? { executablePath: process.env.CHROME } : {}),
  args: ["--no-sandbox", "--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--autoplay-policy=no-user-gesture-required"] });
const errors = [];
const shot = async (page, name, w, h) => {
  await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(r)))));
  await settle(500);
  await page.screenshot({ path: `${outDir}/${name}-${w}x${h}.png` });
  console.log("shot", name, `${w}x${h}`);
};
async function boot(w, h) {
  const page = await browser.newPage();
  page.on("pageerror", e => errors.push(String(e)));
  page.on("console", m => { if (m.type() === "error" && !/Failed to load resource|404/.test(m.text())) errors.push(m.text()); });
  await page.setViewport({ width: w, height: h, isMobile: true, hasTouch: true, isLandscape: true, deviceScaleFactor: 1 });
  await page.goto(`${BASE}/nodspel/?${new URLSearchParams({ seed: "dead-air-shot", mode: "deadair", q: "high", debug: "1" })}`, { waitUntil: "load", timeout: 90000 });
  await page.waitForSelector("#tutorial-start", { visible: true, timeout: 60000 });
  await page.waitForFunction(() => !document.getElementById("boot-loader"), { timeout: 60000 });
  await page.click("#tutorial-start");
  await page.waitForFunction(() => !!window.__NR?.round?.()?.deadAir, { timeout: 30000 });
  await settle(600);
  await page.evaluate(() => { globalThis.PRBitCard?.hide?.(); document.querySelectorAll('.bit-card,#bit-card').forEach(e => e.remove());
    const r = window.__NR.round(); r.health = 100000; r.maxHealth = 100000;
    for (const e of r.level.enemies) { e.aggro = false; e.alertAt = null; } });
  return page;
}
const tp = (page, x, z) => page.evaluate((x, z) => window.__NR.teleport(x, z), x, z);
const calm = page => page.evaluate(() => { globalThis.PRBitCard?.hide?.(); const r = window.__NR.round(); for (const e of r.level.enemies) { e.aggro = false; e.alertAt = null; e.windupAt = null; } });
try {
  for (const [w, h] of SIZES) {
    const page = await boot(w, h);
    await tp(page, -9, 1.5); await calm(page); await shot(page, "01-approach", w, h);
    await tp(page, 7.5, -13.2); await calm(page); await shot(page, "02-workshop", w, h);
    await tp(page, 19.8, 1.2); await calm(page); await shot(page, "03-relay-turret", w, h);
    await tp(page, 30, -13.6); await calm(page); await shot(page, "04-radio-room", w, h);
    await tp(page, 26, 13.4); await calm(page); await shot(page, "07-ammo-storage", w, h);
    await tp(page, -5, 11); await calm(page); await shot(page, "08-barracks", w, h);
    await tp(page, 30, -16.9); await settle(400); await calm(page); await shot(page, "05-recording-taken", w, h);
    await tp(page, -2.6, 11); await settle(600); await calm(page); await shot(page, "09-barracks-awake", w, h);
    await tp(page, 7.5, 12); await settle(300); await tp(page, 7.5, 14.2); await settle(1800);
    await page.waitForFunction(() => window.__NR.round().over, { timeout: 10000 }).catch(() => {});
    await settle(800); await shot(page, "06-result", w, h);
    const res = await page.evaluate(() => { const r = window.__NR.round(); return { reason: r.reason, mission: r.missionItems, levelsCleared: r.levelsCleared }; });
    console.log("result", JSON.stringify(res));
    await page.close();
  }
} finally { await browser.close(); server.close(); }
if (errors.length) { console.error("page errors:", JSON.stringify(errors.slice(0, 10))); process.exitCode = 1; }
console.log(`shot-dead-air: done (screenshots in ${outDir})`);
