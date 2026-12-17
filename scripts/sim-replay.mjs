// Run a raid headless from a seed and an input file (docs/determinism.md):
//   node scripts/sim-replay.mjs <file.json>            -> ticks, outcome, final hash, hash every 60 ticks
//   node scripts/sim-replay.mjs --seed <seed> [ticks]   -> an idle raid on that seed (no input)
import { readFile } from "node:fs/promises";
import { runSimReplay, SIM_REPLAY_VERSION } from "../nodspel/raid-sim-replay.mjs";
const args = process.argv.slice(2);
const file = args[0] === "--seed" ? { v: SIM_REPLAY_VERSION, seed: args[1] ?? "seed", ticks: Number(args[2] ?? 1800), inputs: [] } : JSON.parse(await readFile(args[0], "utf8"));
const t0 = performance.now(), r = runSimReplay(file);
console.log(JSON.stringify({ seed: file.seed, ticks: r.ticks, seconds: +(r.ticks / 30).toFixed(1), over: r.over, reason: r.reason, hash: r.hash,
  matchesExpected: file.expect ? r.hash === file.expect.hash && r.ticks === file.expect.ticks : null, ms: Math.round(performance.now() - t0), hashes: r.hashes }, null, 1));
