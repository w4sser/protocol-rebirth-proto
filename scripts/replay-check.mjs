// Record -> replay check (docs/determinism.md): plays a short solo raid in headless Chrome with real keyboard
// input (walk, dash, shoot, heal), exports the recording, replays it with ?replay=<file>, and checks every state
// hash plus the final one. Exit code 1 on divergence.
// Usage: node scripts/replay-check.mjs [seed] [seconds]
//   PPTR_DIR=<dir with puppeteer(-core)> (default /workspace/pptr), CHROME=<chrome binary> (optional)
import http from "node:http";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { createRequire } from "node:module";
import { resolve, extname, sep, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { tmpdir } from "node:os";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const seed = process.argv[2] || "replay-check";
const seconds = Number(process.argv[3] || 25);
const require = createRequire(join(process.env.PPTR_DIR || "/workspace/pptr", "package.json"));
let puppeteer;
try { puppeteer = require("puppeteer"); } catch { puppeteer = require("puppeteer-core"); }
const types = { ".html": "text/html", ".js": "application/javascript", ".mjs": "application/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".webp": "image/webp", ".png": "image/png", ".jpg": "image/jpeg", ".glb": "model/gltf-binary", ".m4a": "audio/mp4", ".ogg": "audio/ogg" };
const recFile = join(tmpdir(), `pr-replay-${process.pid}.json`);
const server = http.createServer(async (req, res) => {
  const p = decodeURIComponent(new URL(req.url, "http://x").pathname);
  if (p === "/__replay.json") { try { res.writeHead(200, { "Content-Type": "application/json" }); res.end(await readFile(recFile)); } catch { res.writeHead(404); res.end(); } return; }
  const target = resolve(root, "." + (p.endsWith("/") ? p + "index.html" : p));
  if (!target.startsWith(root + sep)) { res.writeHead(403); res.end(); return; }
  try { res.writeHead(200, { "Content-Type": types[extname(target)] ?? "application/octet-stream", "Cache-Control": "no-store" }); res.end(await readFile(target)); }
  catch { res.writeHead(404); res.end("Not found"); }
});
await new Promise(r => server.listen(0, "127.0.0.1", r));
const BASE = "http://127.0.0.1:" + server.address().port;
const settle = ms => new Promise(r => setTimeout(r, ms));
const browser = await puppeteer.launch({ headless: "new", protocolTimeout: 300000, ...(process.env.CHROME ? { executablePath: process.env.CHROME } : {}),
  args: ["--no-sandbox", "--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--autoplay-policy=no-user-gesture-required"] });
const errors = [];
async function open(query) {
  const page = await browser.newPage();
  page.on("pageerror", e => errors.push(String(e)));
  await page.setViewport({ width: 844, height: 390, isMobile: false, hasTouch: false, deviceScaleFactor: 1 });
  await page.goto(`${BASE}/nodspel/?${query}`, { waitUntil: "load", timeout: 120000 });
  return page;
}
let failed = false;
try {
  // 1. Record: a post-FTUE solo Depth raid with keyboard input.
  const page = await open(new URLSearchParams({ seed, raids: "5", debug: "1", q: "low" }).toString());
  await page.waitForFunction(() => !!window.__NR?.round?.(), { timeout: 120000 });
  await page.waitForFunction(() => !document.getElementById("boot-loader"), { timeout: 120000 }).catch(() => {});
  for (const sel of [".raid-tap-gate", "#tutorial-start"]) { const el = await page.$(sel); if (el) { await el.click().catch(() => {}); await settle(400); } }
  await page.waitForFunction(() => window.__NR.round().pauseAt == null, { timeout: 30000 }).catch(() => {});
  // Inspector: a game key pressed while the settings menu is open is logged as eaten by that layer.
  await page.evaluate(() => window.__NR.openSettings()); await settle(300);
  await page.keyboard.down("KeyD"); await settle(40); await page.keyboard.up("KeyD");
  const eaten = await page.evaluate(() => window.__pr.inputs().filter(e => e.eatenBy).map(e => `${e.what}->${e.eatenBy}`));
  await page.evaluate(() => window.__NR.closeSettings()); await settle(300);
  if (!eaten.length) { console.log("inspector: key during settings was not reported as eaten"); failed = true; } else console.log(`inspector: eaten ${eaten.join(", ")}`);
  const plan = ["KeyD", "KeyS", "KeyA", "KeyW"], end = Date.now() + seconds * 1000;
  for (let i = 0; Date.now() < end; i++) {
    const key = plan[i % plan.length];
    await page.keyboard.down(key); await settle(350 + (i % 3) * 120);
    if (i % 2 === 0) { await page.keyboard.down("Space"); await settle(30); await page.keyboard.up("Space"); }
    if (i % 5 === 3) { await page.keyboard.down("ShiftLeft"); await settle(40); await page.keyboard.up("ShiftLeft"); }
    if (i % 9 === 4) { await page.keyboard.down("KeyQ"); await settle(30); await page.keyboard.up("KeyQ"); }
    await page.keyboard.up(key); await settle(60);
  }
  await settle(300);
  const rec = await page.evaluate(() => window.__NR.replayExport());
  const live = await page.evaluate(() => ({ hash: window.__NR.stateHash(), pos: window.__NR.state().position }));
  await page.close();
  await writeFile(recFile, JSON.stringify(rec));
  console.log(`recorded: ${rec.frames.length} frames, ${rec.actions.length} actions, ${rec.hashes.length} hashes, partial=[${rec.partial}] final=${rec.finalHash}`);
  // 2. Replay.
  const rp = await open(new URLSearchParams({ replay: `${BASE}/__replay.json`, debug: "1", q: "low" }).toString());
  await rp.waitForFunction(() => window.__NR?.replay?.().mode === "replay" && !!window.__NR.round?.(), { timeout: 120000 });
  // Inspector during the replay: hold at a frame, take a screenshot and a snapshot, then let it run on.
  const at = Math.min(120, rec.frames.length - 1);
  const shot = await rp.evaluate(at => window.__pr.screenshotAt(at, { hold: true }).then(r => ({ frame: r.frame, bytes: r.image?.length ?? 0 })), at);
  const snap = await rp.evaluate(() => { const s = window.__pr.inspect(); return { frame: s.frame, enemies: s.enemies.length, player: !!s.player, overlays: s.ui.overlays }; });
  await rp.evaluate(() => window.__pr.resume());
  console.log(`inspector: screenshot at frame ${shot.frame} (${shot.bytes} bytes), inspect frame ${snap.frame}, ${snap.enemies} enemies, overlays [${snap.overlays}]`);
  if (shot.frame !== at || shot.bytes < 1000 || snap.frame !== at || !snap.player) failed = true;
  await rp.waitForFunction(() => window.__NR.replay().done, { timeout: (seconds + 120) * 1000, polling: 250 });
  const st = await rp.evaluate(() => ({ ...window.__NR.replay(), final: window.__NR.stateHash(), pos: window.__NR.state().position }));
  await rp.close();
  console.log(`replay: frames ${st.frame}/${st.frames}, hashes checked ${st.checked}, diverged at ${st.divergedAt ?? "-"}, final ${st.final} (recorded ${rec.finalHash})`);
  if (st.divergedAt != null || st.final !== rec.finalHash || st.checked !== rec.hashes.length) failed = true;
  if (failed) console.log("live", JSON.stringify(live), "replay", JSON.stringify(st));
} finally { await browser.close(); server.close(); }
if (errors.length) console.error("page errors:", JSON.stringify(errors.slice(0, 8)));
console.log(failed ? "replay-check: FAILED" : "replay-check: OK");
process.exitCode = failed ? 1 : 0;
