# Co-op and multiplayer plan

Status: plan approved in outline by Robert (12 Dec 2026). Step 1a is built; later steps each need
their own design sign-off before building.

## Owner decisions (12 Dec 2026)
- Co-op first, then PvP extraction. Both will exist.
- 2 to 4 players per raid.
- Friends via room code first. Matchmaking with strangers comes later.
- Server: Colyseus on Render (same setup as WARLINE). GitHub `main` is the source of truth.

## Approach: server-authoritative from the start
The server runs the raid simulation; clients send input commands and render snapshots, predicting
only their own operator. Co-op does not strictly need this, PvP does, and building co-op on a
host-authoritative model would mean rebuilding it for PvP.

Mobile browsers get WebSocket only (no WebRTC peer-to-peer).

## Steps
1. **Multiplayer-ready simulation, no network.**
   - 1a (done): `nodspel/raid-sim.mjs`, a headless fixed-tick (30 Hz) step built from the existing
     raid modules, driven by input commands, with its own clock. `tests/raid-sim.test.mjs` proves
     same seed + same inputs = same raid tick for tick. `game.mjs` is untouched.
   - 1b: `game.mjs` calls `stepRaidSim` instead of its inline frame logic and only presents
     `sim.events` and state (HUD, audio, FX). One source of truth. Must feel identical.
   - 1c: per-player state. Today `round` is both the raid and the player (health, shield, bag,
     backpack, equip, kit, perks, stakes, telemetry, `round.shooter`). Split into
     `round.players[]`; enemies pick targets among players.
2. **Co-op, 2 to 4 players.** Colyseus room runs `raid-sim`; room codes; client prediction for the
   own operator, interpolation for everyone else. Needs a design proposal first (below).
3. **Accounts and server-owned stash.** Anonymous start, reconnect, loot saved on the server
   instead of `localStorage` (required before PvP, otherwise loot can be forged).
4. **PvP extraction.** Same server plus lag compensation for shots and anti-cheat checks.

## Findings from step 1a
- The raid modules already run in Node and use seeded randomness only. A full bunker raid tick
  costs about 1 ms on a small VM, so one free Render instance can hold many rooms.
- `levels.js` keeps the area, hard mode and level mode in module-level variables (`setArea`,
  `setHard`, `setLevelMode`). A server running two raids at once would mix them up. They must move
  into the round/level before step 2.
- Hitstop and the perk-pick pause freeze game time. A shared world cannot freeze for one player:
  hitstop becomes presentation-only and perk picks must not pause the raid in co-op.
- `depthJambAssist` (movement help in door jambs) lives in `game.mjs`; it has to move into a sim
  module in 1b so client and server agree on movement.
- Several modules are imported under two different `?v=` tags and therefore load twice. Harmless
  today because state lives on the `round` object; keep it that way.
- Not yet in the headless step: FTUE scripting, infiltrate/stealth mode, BIT (follow, heal,
  distract), tools thrown by input, inventory actions (swap, drop, medkit). These join in 1b/1c.

## Design questions for the co-op proposal (step 2)
- Down state and revive, or is a dead player out until the raid ends?
- Loot: one pickup for whoever grabs it, or a copy per player?
- Extraction: together, or each player on their own?
- Enemy count and health scaling per player; how DDA works for a group.
- Does every player bring their own BIT?
- Which mode first: Depth Raid in the bunker, or the archipelago?
