# Deterministic raids, replay and the agent inspector

Owner brief (Grok, 16 Dec 2026): make raid bugs reproducible and verifiable by agents without a human playing.
Dev tooling only: no visible change, no feel change, no performance cost, the zero-menu first raid untouched.

## Step 0 — what was and wasn't deterministic (audit, 16 Dec 2026, v2.39.0)

**Already deterministic**
- Level generation: every layout, loot table, encounter and wave roll comes from `randomFromSeed(seed:…)`
  (levels.js, stakes.js, big-level.js, perks.js card shuffles). Same seed + same launch context = same level.
- The simulation modules (round, combat, encounters, weapon, tools, dash, stakes, depth-raid, physics, house,
  stealth, bit-distract, dead-air…) take `now` and `dt` as arguments and never read a clock themselves.
- `nodspel/raid-sim.mjs` (the co-op server's simulation) already steps a raid on a fixed 30 Hz tick from input
  commands, with no DOM, Three.js or wall time.

**Not deterministic**
1. **Weapon spread used `Math.random`** — in single player *and* in raid-sim (the co-op server), because
   `weapon.rand` was never set. The only gameplay `Math.random` left.
2. **The single-player clock is the wall clock**: `gameClock()` = `Date.now() − pausedMs`; dt is the real frame
   time (capped at 40 ms). Shader warm-ups added fractional `performance.now()` time to `pausedMs`.
3. **Input arrives between frames**: touch/mouse/keyboard handlers fire, dash, heal, throw tools, swap gear and
   pause the round at arbitrary wall times.
4. **Async load order**: enemy GLBs land at different times; each landing triggers a shader warm-up that pauses
   the game clock for its duration. Level cards and BIT cards pause/resume on `setTimeout`.
5. **Launch context outside the URL**: DDA knobs, sticky modes, seen-cards and similar come from localStorage.
6. Presentation randomness (dust, sparks, loot bursts, operator FX, BIT result lines) — never touches state; stays.

## Plan (four small PRs)

1. **Core** (2.35.0): one seeded gameplay RNG (`raid-rng.js`, state on `round.rngState`) for weapon spread in
   single player and raid-sim; all simulation wall-clock reads go through `raidWall()`; integer game clock; a
   guard test that keeps `Math.random`/`Date.now`/`performance.now` out of the simulation modules.
2. **Record / replay / hash** (2.36.0): each solo raid records its launch, the localStorage values it read, and per
   frame the game clock, frame mode (run / hitstop / paused), stick and aim; discrete actions (fire, dash, heal,
   tool, BIT distract) are recorded with their clock and replayed at the same point. Last 5 raids in localStorage,
   export from Settings → Performance log. `?replay=<key>` replays in the browser; a state hash every 60 frames.
3. **Headless CI** (2.37.0): a Node runner for raid-sim with a seed and an input file, faster than real time;
   golden replays (normal, death, extraction) in `npm test`.
4. **Inspector** (2.38.0): `window.__pr.inspect()`, `__pr.screenshotAt(frame)` in replay, "input eaten by X" log,
   behind `?debug=1`.

### Why not a fixed 60 Hz game-logic step in the browser

The brief suggests a fixed 60 Hz accumulator. Without render interpolation of every moving thing, a fixed step
judders on 90/120 Hz screens (0 or 1 step per frame) and costs extra simulation steps on slow frames; adding
interpolation touches every visual in game.mjs. Both risk the feel and fps the brief says must not change.
Replays get the same guarantee another way: the simulation is a pure function of (seed, launch, per-frame
clock + mode + input, actions), so recording those exact values reproduces the raid bit for bit. The fixed-step
path the brief asks for already exists in raid-sim (30 Hz), which is what the headless CI runs use.

## Recording and replaying a raid (PR 2, 2.36.0)

- **Recording is automatic** for every solo raid (not co-op). The last 5 are kept in localStorage
  (`pr.replays`, one entry per raid under `pr.replays.<key>`); a full store drops the oldest.
  A recording holds the launch URL, the seed, the raid's start time, the localStorage values the raid read,
  per frame the game clock delta, frame mode and (when changed) stick and aim, the discrete actions with their
  clock and aim/facing, and a state hash every 60 simulated frames. ~15 bytes per frame while moving.
- **Export:** Paused / Settings → Performance log → On → **Save replay** downloads the current raid (or, between
  raids, the last one) as `raid-<seed>-<time>.json`.
- **Replay:** `nodspel/?replay=last`, `?replay=<key>` (from `window.__NR.replays()` with `?debug=1`), or
  `?replay=<url to a .json file>`. The replay uses an in-memory copy of the recorded localStorage values (the
  real save is never touched), puts the recorded launch URL back, starts itself, and ignores live input.
  Add `&debug=1` for `window.__NR.replay()` → `{frame, frames, checked, divergedAt, expected, got, done}`.
- **Check:** `node scripts/replay-check.mjs [seed] [seconds]` plays a raid with real keyboard input in headless
  Chrome, exports, replays and compares every hash and the final state.

Replayed actions: fire (tap and aimed), dash, heal, tool throw/tap, BIT distract / JACK, Infiltrate weapon swap.
Not replayed yet (the recording is marked `partial` with the kind): inventory, loot swap, gear/weapon offers,
equip from backpack. Debug hooks (teleport, demos) are not recorded either.

## Headless runs (PR 3, 2.37.0)

- `nodspel/raid-sim-replay.mjs` runs a raid on raid-sim from `{v:1, seed, area, ticks, inputs:[{tick, action, data}]}`
  (`move`/`aim` hold until changed; `fire`, `tap`, `dash`, `heal` act on their tick) with a state hash every 60
  ticks. A 100-second raid takes about a second.
- `node scripts/sim-replay.mjs <file.json>` or `--seed <seed> [ticks]` prints ticks, outcome and hashes.
- Golden replays in `nodspel/tests/golden/` (an extraction with loot and a kill, a death, a 60-second raid still
  running) are checked by `nodspel/tests/golden-replay.test.mjs` in CI (~6 s). They were played by the bot in
  `scripts/make-golden-replays.mjs`. **If a change is meant to alter the simulation**, regenerate them with
  `node scripts/make-golden-replays.mjs` and say so in the PR.
- Browser recordings (PR 2) and raid-sim input files are different formats: the single-player loop in game.mjs
  is not raid-sim (that is plan step 1b of docs/multiplayer-plan.md). Browser recordings are checked with
  `scripts/replay-check.mjs`.

## Agent inspector (PR 4, 2.38.0) — only with `?debug=1` or in a replay

- `window.__pr.inspect()` → JSON: `frame` (recording/replay frame), `clock`, `raidMs`; `player` (position, health,
  shield, aim, dash, weapon, bag, kit, carried mission items); `enemies` (id, type, encounter, position, hp,
  state dead/inactive/asleep/stunned/aggro/idle, target, distance); `round` (seed, over/reason, paused, hitstop,
  time left, zone, objective); `ui` (visible overlays, tutorial/result/paused flags); the last 20 `inputs`; and
  the replay status.
- `window.__pr.inputs()`: the last 20 pointer/key inputs with their consumer (`game`, `popup`, `menu`, `hud`,
  `paused`, `input`) and, when the game acted on one, the action (`fire`, `dash`, …). A press aimed at the play
  area that lands on a popup/menu backdrop or while the game is paused logs `input eaten by <layer>` in the
  console (button presses are deliberate and not reported).
- `window.__pr.screenshotAt(frame, {hold})` → `Promise<{frame, image}>` (PNG data URL) when the replay reaches
  `frame`; `hold:true` stops the replay there until `window.__pr.resume()`.

## Remaining non-determinism

- Browser replays need the same code version (`rec.version` is stored; replays across versions may diverge).
- Not replayed: inventory, loot swap, gear/weapon offers, equip from backpack (recordings say `partial`), and
  debug hooks (teleport, demos). FTUE scripted beats run on real timers and are not covered.
- Co-op raids are not recorded (the server's raid-sim is already deterministic; see the headless runs).
- Single-player and raid-sim are separate simulations; golden headless replays cover raid-sim only.
