// DEAD AIR turret (the floor's boss, docs/GAME-notes.md): plays the Relay Hall encounter twice in a real browser
// and captures it at phone size. Run A (wrong way): stand in the turret's front arc and shoot into the shield.
// Run B (intended): break the Workshop generator, then hit the turret from behind until it falls.
// Usage: node scripts/shot-dead-air-turret.mjs [outdir] [WxH]
//   PPTR_DIR=<dir with puppeteer installed> (default /workspace/pptr), CHROME=<chrome binary> (optional)
import http from "node:http";
import { readFile, mkdir, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { resolve, extname, sep, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const outDir = resolve(process.argv[2] || "/workspace/prp-dead-air-turret");
const require = createRequire(join(process.env.PPTR_DIR || "/workspace/pptr", "package.json"));
let puppeteer;
try { puppeteer = require("puppeteer"); } catch { puppeteer = require("puppeteer-core"); }
const types = { ".html": "text/html", ".js": "application/javascript", ".mjs": "application/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".webp": "image/webp", ".png": "image/png", ".jpg": "image/jpeg", ".glb": "model/gltf-binary", ".m4a": "audio/mp4", ".ogg": "audio/ogg" };
const sizeArg = process.argv[3] ? process.argv[3].match(/^(\d+)x(\d+)$/) : null;
const [W, H] = sizeArg ? [Number(sizeArg[1]), Number(sizeArg[2])] : [844, 390];
const server = http.createServer(async (req, res) => {
  const p = decodeURIComponent(new URL(req.url, "http://x").pathname);
  const target = resolve(root, "." + (p.endsWith("/") ? p + "index.html" : p));
  if (!target.startsWith(root + sep)) { res.writeHead(403); res.end(); return; }
  try { const body = await readFile(target); res.writeHead(200, { "Content-Type": types[extname(target)] ?? "application/octet-stream", "Cache-Control": "no-store" }); res.end(body); }
  catch { res.writeHead(404); res.end("Not found"); }
});
await new Promise(r => server.listen(0, "127.0.0.1", r));
const BASE = "http://127.0.0.1:" + server.address().port;
await mkdir(outDir, { recursive: true });
const settle = ms => new Promise(r => setTimeout(r, ms));
const browser = await puppeteer.launch({ headless: "new", ...(process.env.CHROME ? { executablePath: process.env.CHROME } : {}),
  args: ["--no-sandbox", "--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const errors = [], log = {};
const frames = page => page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(r)))));
const shot = async (page, name) => { await frames(page); await page.screenshot({ path: `${outDir}/${name}-${W}x${H}.png` }); console.log("shot", name); };
const turret = page => page.evaluate(() => { const r = window.__NR.round(), t = r.level.enemies.find(e => e.deadAirTurret), s = window.__NR.project(t.x, t.z);
  // Which right-hand controls (fire stick, BIT, DASH, tool) sit over the turret's ground point right now.
  const under = [...document.querySelectorAll("#aim-stick,#dash,#bit-distract,#tool-btn")].filter(el => { if (el.hidden || !el.offsetParent) return false; const b = el.getBoundingClientRect(); return s.x >= b.left && s.x <= b.right && s.y >= b.top - 20 && s.y <= b.bottom; }).map(el => el.id);
  return { health: t.health, phase: t.attackPhase ?? null, windup: t.windupAt != null, blockedAt: t.blockedAt ?? null, shieldDownUntil: t.shieldDownUntil ?? 0, powerCut: !!r.powerCut, screen: { x: Math.round(s.x), y: Math.round(s.y) }, underControls: under, playerHealth: r.health }; });
// The turret's and the operator's on-screen size (px): mesh bounds projected through the raid camera.
const sizes = page => page.evaluate(() => {
  const scene = window.__NR.getScene(), cam = window.__NR.getCamera(), r = window.__NR.round(), t = r.level.enemies.find(e => e.deadAirTurret), op = window.__NR.operator?.();
  const pos = window.__NR.state().position, near = (o, c, rad) => { const V = o.position.constructor, w = new V(); o.getWorldPosition(w); return Math.hypot(w.x - c.x, w.z - c.z) < rad; };
  const measure = (pick) => { let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    scene.traverse(o => { if (!o.isMesh || !o.visible || !o.geometry || !pick(o)) return; let vis = true; for (let p = o; p; p = p.parent) if (!p.visible) vis = false; if (!vis) return;
      o.geometry.boundingBox ?? o.geometry.computeBoundingBox(); const b = o.geometry.boundingBox, V = o.position.constructor;
      for (const x of [b.min.x, b.max.x]) for (const y of [b.min.y, b.max.y]) for (const z of [b.min.z, b.max.z]) {
        const q = new V(x, y, z).applyMatrix4(o.matrixWorld).project(cam), sx = (q.x + 1) / 2 * innerWidth, sy = (1 - q.y) / 2 * innerHeight;
        x0 = Math.min(x0, sx); x1 = Math.max(x1, sx); y0 = Math.min(y0, sy); y1 = Math.max(y1, sy); } });
    return Number.isFinite(x0) ? { w: Math.round(x1 - x0), h: Math.round(y1 - y0) } : null; };
  const turretParts = new Set(["base", "turret_head", "front_armor", "cannon", "optic", "weakpoint"]);
  const underPart = o => { for (let p = o; p; p = p.parent) if (turretParts.has(p.name)) return true; return false; };
  return { turret: measure(o => underPart(o) && near(o, t, 2.5)), operator: op ? measure(o => { for (let p = o; p; p = p.parent) if (p === op || p === op.group || p === op.root) return true; return false; }) : null };
});
async function boot() {
  const page = await browser.newPage();
  page.on("pageerror", e => errors.push(String(e)));
  await page.setViewport({ width: W, height: H, isMobile: true, hasTouch: true, isLandscape: true, deviceScaleFactor: 1 });
  await page.goto(`${BASE}/nodspel/?${new URLSearchParams({ seed: "dead-air-turret", mode: "deadair", q: "high", debug: "1" })}`, { waitUntil: "load", timeout: 90000 });
  await page.waitForSelector("#tutorial-start", { visible: true, timeout: 60000 });
  await page.waitForFunction(() => !document.getElementById("boot-loader"), { timeout: 60000 });
  await page.click("#tutorial-start");
  await page.waitForFunction(() => !!window.__NR?.round?.()?.deadAir, { timeout: 30000 });
  await page.evaluate(() => { window.__NR.setMoodAutoDowngradeEnabled?.(false); const r = window.__NR.round(); r.health = r.maxHealth = 100000;
    // Only the turret and its generator matter here: park the patrols so they never block a shot.
    for (const e of r.level.enemies) if (!e.deadAirTurret && !e.deadAirGenerator) { e.active = false; e.health = 0; } });
  await settle(800);
  return page;
}
const tp = (page, x, z) => page.evaluate((x, z) => window.__NR.teleport(x, z), x, z);
// Real input: the desktop mouse aims at the target's spot on screen; hold and release fires (aim assist applies).
async function fire(page, n, which = "turret") {
  for (let i = 0; i < n; i++) {
    const p = await page.evaluate(w => { const e = window.__NR.round().level.enemies.find(e => w === "turret" ? e.deadAirTurret : e.deadAirGenerator); return window.__NR.project(e.x, e.z); }, which);
    await page.mouse.move(p.x, p.y); await page.mouse.down(); await settle(260); await page.mouse.up(); await settle(450);
  }
}
try {
  // Run A: the wrong way. Walk in through the west door and trade shots with the shielded front.
  let page = await boot();
  await tp(page, 20, 0.5); await settle(1200);
  log.entry = await turret(page); log.entrySize = await sizes(page); await shot(page, "A1-entry");
  await page.waitForFunction(() => window.__NR.round().level.enemies.find(e => e.deadAirTurret).windupAt != null, { timeout: 8000 }).catch(() => {});
  log.windup = await turret(page); await shot(page, "A2-windup");
  await tp(page, 24.5, -2.2); await settle(400);
  const before = await turret(page);
  await fire(page, 4);
  log.wrongWay = { before, after: await turret(page) }; await shot(page, "A3-front-blocked");
  await page.close();
  // Run B: the intended way. Generator first, then the back of the turret.
  page = await boot();
  await tp(page, 9.5, -17.5); await settle(300); await fire(page, 3, "generator"); await settle(600);
  log.generator = await turret(page);
  await tp(page, 32.4, -6.2); await settle(150); await shot(page, "B1-behind");
  let shots = 0; log.intendedMid = null;
  while (shots < 14 && (await turret(page)).health > 0) { await fire(page, 1); shots++; (log.intendedHealth ??= []).push((await turret(page)).health); if (shots === 4) { log.intendedMid = await turret(page); await shot(page, "B2-after-4-shots"); } }
  await settle(500);
  log.intended = { ...(await turret(page)), shotsToKill: shots }; await shot(page, "B3-turret-down");
  await page.close();
} finally { await browser.close(); server.close(); }
await writeFile(join(outDir, "turret-log.json"), JSON.stringify({ size: `${W}x${H}`, ...log, errors }, null, 2));
console.log(JSON.stringify(log, null, 1));
if (errors.length) { console.error("page errors:", JSON.stringify(errors.slice(0, 10))); process.exitCode = 1; }
