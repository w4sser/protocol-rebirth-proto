# Co-op and multiplayer plan

Status (12 Dec 2026): co-op is playable end to end (lobby, 2-4 players, one shared Depth Raid).
Single player runs on its old code path and is unchanged. PvP is not started.

## Owner decisions (Robert, 12 Dec 2026)
- Co-op first, then PvP extraction. Both will exist.
- 2 to 4 players per raid.
- Friends via room code first. Matchmaking with strangers comes later.
- Server on Render (same account as WARLINE). GitHub `main` is the source of truth.

## Superseded earlier decisions (kept for the record)
- "PvE only, no PvP" (AGENTS.md locked list, Oct–Nov 2026) is **historical**. The 12 Dec decision above replaces it.
- M1 (6 Nov 2026, `docs/design-decisions.md`) framed PvP and longer co-op as "future exploration only" with no
  networking or backend work authorized. That framing is **historical**. Its point that the quick mode's rules
  do not automatically define other modes still holds. Register entry: MP1 (consistency pass, 21 Dec 2026).
- Still open for the owner: the PvP ruleset (squads, AI threats, loss on death), whether inventories and
  progression are shared across modes, and whether any BIT skill may affect other players.

## How it works
The server is authoritative: it runs the raid, clients send input and draw what the server says.
PvP needs that, and building co-op any other way would mean rebuilding it later.

| Part | File | Role |
|---|---|---|
| Raid simulation | `nodspel/raid-sim.mjs` | Fixed 30 Hz tick, input commands in, no DOM/Three/wall clock. Shared level + per-player health, bag, weapon. |
| Enemy targeting | `nodspel/combat.js` (`stepCombatCoop`) | Each enemy fights the nearest living player; shots and blasts can hit anyone. Single player takes the old path. |
| Wire format | `nodspel/net-sync.mjs` | Both sides build the same level from the seed, so snapshots carry only what changed. |
| Server | `server/room.mjs`, `server/index.mjs` | Rooms with 4-letter codes, loading gate, 15 snapshots a second, rejoin by token. Plain WebSocket (`ws`). |
| Lobby | `nodspel/coop.html` | Callsign, create or join a squad, invite link, leader starts. Opened from the CO-OP button on the base's location screen (co-op areas only, `data/raid-coop.js` `areas`). |
| Raid client | `nodspel/game.mjs` (co-op section), `nodspel/coop-avatars.mjs` | Predicts own movement, applies snapshots into the same objects the renderer already reads, draws the other operators. |
| Tuning | `data/raid-coop.js` | Everything numeric: squad size, enemy health per extra player, rates, server address. |

Plain WebSocket instead of Colyseus: the sync is custom (seeded level + diffs), the game has no
build step to bundle a client library, and the room code fits in one small file. `Room` has the
same shape as a Colyseus room (join, leave, message, tick), so swapping later is contained.

## Co-op rules in this first version (defaults chosen to get it playable; all open to change)
- Mode: Depth Raid in the bunker or the archipelago, picked by the squad leader.
- Everyone starts with the base operator, the basic carbine and one medkit. Own gear, perks and
  progress are not brought in yet, because the server does not know them (step 3).
- Enemy health grows 60 % per extra player. Enemy count is unchanged.
- Loot: whoever walks over it gets it. Keycards open the door for everyone.
- Extraction is per player: stand in the beam and you leave with your bag; the others can go on.
- A dead player is out and loses the bag. No revive yet. The raid ends when everyone is out.
- Extracted loot is written to the player's own base like after a solo raid.
- No BIT in co-op, no thrown tools, no picking up gear or weapons from the floor, no pause.

## Known gaps
- A fuel-drum explosion only hurts the player nearest the front of the list, not everyone near it.
- Hunter waves and the heal budget are shared by the squad, not per player.
- Sounds from other players are not positional (a far shot is as loud as a near one).
- Results are trusted from the client. Fine among friends, not for PvP (step 3).
- `levels.js` keeps area/hard/level-mode in module variables. The server resets them before every
  raid it builds (`applyCoopLevelDefaults`), which is safe because generation is synchronous.

## Deploying the server
1. Render dashboard, New, Blueprint, choose this repo. `render.yaml` creates the free web service
   `protocol-rebirth-coop`.
2. If Render gives the service another address, put it in `data/raid-coop.js` `serverUrl`.
3. The free instance sleeps after 15 minutes without players; the lobby says so while it wakes.
4. Client and server must be the same version (the server refuses others with a clear message).
   Both deploy from `main`, so they move together.

Local test: `cd server && npm ci && node index.mjs`, then open
`nodspel/coop.html?server=ws://localhost:2567` from a local static server.

## Tests
- `nodspel/tests/raid-sim.test.mjs`: determinism for 1-3 players, per-player health/bag/death,
  enemy targeting, squad scaling, per-player extraction.
- `server/tests/room.test.mjs`: lobby, errors, loading gate, input, snapshot sync, rejoin, real socket.
- `node scripts/coop-smoke.mjs`: two headless browsers through lobby, raid, movement, fire and a
  fight; screenshots in `verify-out/coop-*.png`.

## Next steps
1. Robert's answers on the co-op rules above (revive, loot sharing, team vs own extraction, BIT).
3. Step 1b: single player also runs on `raid-sim` so there is one simulation, not two.
4. Step 3: accounts and a server-owned stash (anonymous start, own gear in co-op, no forged loot).
5. Step 4: PvP extraction on the same server (lag compensation for shots, anti-cheat checks).
