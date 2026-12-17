# Deterministic raids, replay and the agent inspector

Owner brief (Grok, 16 Dec 2026): make raid bugs reproducible and verifiable by agents without a human playing.
Dev tooling only: no visible change, no feel change, no performance cost, the zero-menu first raid untouched.

## Step 0 — what was and wasn't deterministic (audit, 16 Dec 2026, v2.35.0)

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
