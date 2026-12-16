// Builds the golden headless replays (docs/determinism.md, PR 3): a scripted bot plays raid-sim raids and the
// input it produced is saved with the result it reached. `npm --prefix nodspel test` replays them and must get
// the same ticks, outcome and every state hash. Re-run this only when a change is MEANT to alter the simulation,
// and say so in the PR.
//   node scripts/make-golden-replays.mjs            -> writes nodspel/tests/golden/*.json
import { writeFile, mkdir } from "node:fs/promises";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { createSimReplay, runSimReplay, SIM_REPLAY_VERSION } from "../nodspel/raid-sim-replay.mjs";
import { refreshSolids } from "../nodspel/raid-sim.mjs";
import { RULES } from "../nodspel/levels.js";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const outDir = resolve(root, "nodspel/tests/golden");
const STEP = 0.25, R = RULES.playerRadius + 0.05;
const q = v => Math.round(v * 1000) / 1000;

function walkable(sim) {
  const level = sim.round.level, solids = refreshSolids(sim);
  const inFloor = (x, z) => [[0, 0], [R, R], [-R, R], [R, -R], [-R, -R]].every(([dx, dz]) => level.floors.some(f => Math.abs(x + dx - f.x) <= f.w / 2 && Math.abs(z + dz - f.z) <= f.d / 2));
  return (x, z) => inFloor(x, z) && !solids.some(o => Math.abs(x - o.x) < o.w / 2 + R && Math.abs(z - o.z) < o.d / 2 + R);
}
// BFS on a 0.25 m grid from `from` to the cell nearest `to`; returns world waypoints.
function path(sim, from, to) {
  const ok = walkable(sim), key = (i, j) => i * 100003 + j, si = Math.round(from.x / STEP), sj = Math.round(from.z / STEP);
  const ti = Math.round(to.x / STEP), tj = Math.round(to.z / STEP), prev = new Map([[key(si, sj), null]]), queue = [[si, sj]];
  let best = [si, sj], bestD = Infinity;
  for (let h = 0; h < queue.length && h < 60000; h++) {
    const [i, j] = queue[h], d = Math.hypot(i - ti, j - tj);
    if (d < bestD) { bestD = d; best = [i, j]; } if (d < 1) break;
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const a = i + di, b = j + dj, k = key(a, b); if (prev.has(k) || !ok(a * STEP, b * STEP)) continue;
      prev.set(k, [i, j]); queue.push([a, b]);
    }
  }
  const out = []; for (let c = best; c; c = prev.get(key(c[0], c[1]))) out.push({ x: c[0] * STEP, z: c[1] * STEP });
  return out.reverse();
}
function play(seed, goal, { maxTicks = 30 * 240, shoot = true } = {}) {
  const file = { v: SIM_REPLAY_VERSION, seed, area: "bunker", ticks: maxTicks, inputs: [] };
  const live = createSimReplay({ ...file, inputs: [] }), sim = live.sim, me = sim.players[0];
  let route = [], lastMove = "0,0", lastAim = "", target = null;
  // The bot plays by pushing input events into the live replay at the current tick, then stepping it.
  const push = (action, data) => { const ev = { tick: sim.tick, action, ...(data ? { data } : {}) }; file.inputs.push(ev); live.pending.push(ev); };
  live.pending = [];
  while (sim.tick < maxTicks && !sim.round.over) {
    const t = sim.tick, enemies = sim.round.level.enemies.filter(e => e.health > 0 && e.active !== false && e.type !== "generator");
    if (t % 15 === 0) {
      target = goal(sim, enemies);
      route = target ? path(sim, me.position, target) : [];
    }
    while (route.length > 1 && Math.hypot(route[0].x - me.position.x, route[0].z - me.position.z) < 0.6) route.shift();
    const next = route[0], dist = next ? Math.hypot(next.x - me.position.x, next.z - me.position.z) : 0;
    const mv = next && dist > 0.15 && Math.hypot(target.x - me.position.x, target.z - me.position.z) > 0.4 ? { x: q((next.x - me.position.x) / dist), z: q((next.z - me.position.z) / dist) } : { x: 0, z: 0 };
    if (`${mv.x},${mv.z}` !== lastMove) { push("move", mv); lastMove = `${mv.x},${mv.z}`; }
    const foe = shoot ? enemies.map(e => ({ e, d: Math.hypot(e.x - me.position.x, e.z - me.position.z) })).filter(o => o.d < 7.5).sort((a, b) => a.d - b.d)[0] : null;
    if (foe) {
      const a = { x: q((foe.e.x - me.position.x) / foe.d), z: q((foe.e.z - me.position.z) / foe.d) };
      if (`${a.x},${a.z}` !== lastAim) { push("aim", a); lastAim = `${a.x},${a.z}`; }
      if (t % 8 === 0) push("fire");
    }
    if (me.own.health < 45 && t % 30 === 0 && (me.own.kit?.medkit ?? 0) > 0) push("heal");
    // Feed this tick's events to the sim the same way a replay file would.
    live.inject(live.pending); live.pending = [];
    live.step();
  }
  file.ticks = sim.tick;
  return file;
}

const goals = {
  // Loot three crates (fighting on the way), then walk out.
  extract: sim => sim.round.level.lootBoxes.filter(b => b.collected).length >= 3 ? sim.round.level.exit : goals.normal(sim),
  death: (sim, enemies) => { const me = sim.players[0].position; return enemies.sort((a, b) => Math.hypot(a.x - me.x, a.z - me.z) - Math.hypot(b.x - me.x, b.z - me.z))[0] ?? null; },
  normal: sim => { const me = sim.players[0].position; const open = sim.round.level.lootBoxes.filter(b => !b.collected && !b.missionItem); return open.sort((a, b) => Math.hypot(a.x - me.x, a.z - me.z) - Math.hypot(b.x - me.x, b.z - me.z))[0] ?? sim.round.level.exit; },
};
const plans = [
  { name: "extract", want: r => r.over && r.reason === "extract" && r.sim.round.enemiesDefeated > 0, opts: {} },
  { name: "death", want: r => r.over && r.reason === "death", opts: { shoot: false } },
  { name: "normal", want: r => !r.over, opts: { maxTicks: 30 * 60 } },
];
await mkdir(outDir, { recursive: true });
for (const plan of plans) {
  let made = null;
  for (let n = 1; n <= 30 && !made; n++) {
    const seed = `golden-${plan.name}-${n}`, file = play(seed, goals[plan.name], plan.opts), r = runSimReplay(file);
    if (!plan.want(r)) { console.log(`${seed}: ${r.reason ?? "running"} at ${r.ticks}, trying another seed`); continue; }
    made = { ...file, expect: { ticks: r.ticks, over: r.over, reason: r.reason, hash: r.hash, hashes: r.hashes } };
  }
  if (!made) throw new Error(`no seed produced a ${plan.name} replay`);
  await writeFile(resolve(outDir, `${plan.name}.json`), JSON.stringify(made) + "\n");
  console.log(`${plan.name}: ${made.seed}, ${made.expect.ticks} ticks (${(made.expect.ticks / 30).toFixed(1)} s), ${made.inputs.length} input events, ${made.expect.reason ?? "still running"}`);
}
