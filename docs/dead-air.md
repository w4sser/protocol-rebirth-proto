# DEAD AIR — gameplay vertical slice

Owner brief: "Protocol Rebirth — Gameplay Vertical Slice: DEAD AIR" (16 Dec 2026). One authored raid that proves
*observation, preparation, a tactical encounter, a discovery and a risky trip home*. This file records the review of
existing systems (brief §11), the conflicts found, the decisions taken and what PR 1 contains.

## Decisions (Robert, 16 Dec 2026)

- **Entry:** a choice in Raid Prep (the Mission panel), after the FTUE, Bunker only. Remembered on the device
  (`pr.mission`). Deterministic test entry: `nodspel/?mode=deadair&seed=<seed>&debug=1`.
- **Built on the INFILTRATE floor registry, with the normal loadout.** DEAD AIR registers as an authored floor
  (`nodspel/dead-air-level.js`) so it reuses the objective line, guide chevrons and walk-in extraction. It is not a
  stealth floor: no cones, alarm, JACK or Infiltrate kit. Gear risk (D1) and Basic Carbine viability (M22) hold.
- **No clear bonus and no clear cache.** There is no room-clear objective; killing everything pays nothing.
- **The recording** (`dead_air_tape`, "Magnetic Recording") is a dedicated mission key: carried outside the bag,
  never Secure-Slot eligible (D1-B), no sale value. It reaches the stash only on a successful extraction; death,
  timeout or abandon report it lost. The result screen shows it with a DEAD AIR line, and BIT speaks once.

## Review of existing systems — conflicts found

| # | Brief asks for | Existing rule / system | Resolution in PR 1 |
|---|---|---|---|
| 1 | Reuse "generators and electrical hazards" for the power moment | Shock pads / shoot-box cut by the owner (8 Dec 2026, "usel oavsett") | No pads. The Workshop generator feeds the turret shield; the earned reversal uses the approved **fuel drums** on the patrol crossing. |
| 2 | Player-chosen Infiltrate-style authored floor | Infiltrate replaces the loadout with its own kit | DEAD AIR keeps the player's loadout and ordinary combat AI. |
| 3 | Extraction "returns to an existing extraction point" | Extract never in the first room or in a corridor (Robert, Dec 2026); D2 return extract open from the start | Extract in its own EXIT room south of the Hall, always open. |
| 4 | "No mandatory room-clear objective" | Depth Raid pays a clear bonus and drops a clear cache | Switched off for DEAD AIR (`depth-raid.js`). |
| 5 | Mission item credited only after extraction | No mission-item concept yet; Secure Slot rules exist only as design | New `missionItem` pickup path in `round.js`, `missionItems` / `missionLost` in the raid result, meta adds it once. |
| 6 | Room identity steers loot | Loot tables are per area/level, not per room | Small per-room weight pools in `data/raid-dead-air.js`, seeded per raid; never a guaranteed material. |
| 7 | Generator powers the turret | The generator only shields nodes today | `enemy.powers` on a generator: breaking it drops the fed turret's shield for good. |
| 8 | Hero-room props (receiver racks, consoles, workbenches) | Teal consoles and random props removed from the painted look; no reel-deck/workbench GLBs | Authored props drawn from the painted props atlas (radio rack, console, filing cabinet, steel) sized to their colliders. No random clutter on this floor. |
| 9 | One active narrative lead (M20C) | No home lead UI exists | Not added in PR 1; the recording is the only lead in the raid. |
| 10 | BIT distraction "where available" | BIT Bay L1 / playtest unlock | Unchanged: available only where it already is. EMP works on the turret as everywhere. |
| 11 | Preserve co-op, FTUE, BIG MAP | Co-op forces Depth mode | DEAD AIR is solo only, never during FTUE/intro, BIG MAP off. |
| 12 | Raid clock | Infiltrate has no area clock | No clock in PR 1: the risk is what you carry. Revisit after the playtest. |

## PR 1 content

- Layout: APPROACH → HALL → WORKSHOP (north, generator) / RELAY HALL (east: shield turret on the Radio Room door,
  two patrols, two fuel drums on their crossing) → RADIO ROOM (the recording); EXIT south of the Hall.
- Tactical solutions: break the Workshop generator (shield gone for good); flank the turret between bursts from the
  cover lines; shoot the drums when both patrols are on the crossing (one shot, two patrols); EMP; BIT distraction
  where unlocked; or slip past during the turret's recovery.
- Clues (observations, not loot): the half-built receiver in the Workshop, the carrier log in the Radio Room.
- Telemetry (local run log, `deadair_*` events): hero-room entry and visit time, objective seen/taken, clues,
  pickups by room, power cut, EMP on the turret, drums, how the turret fell, BIT distraction; extraction, death and
  damage are already logged.
- Tests: `nodspel/tests/dead-air.test.mjs`. Captures: `node scripts/shot-dead-air.mjs`.

## DEAD AIR 2 (Dec 2026)

- **Rooms (2.39.0):** two optional dead-end side rooms. AMMO STORAGE south of the Relay Hall (shelving,
  sealed crates, one keeper pacing the shelves; loot leans to equipment). BARRACKS west of the Exit (bunks,
  lockers, a foot locker; common salvage). Each has its own weighted pool in `data/raid-dead-air.js`.
- **High-risk salvage (2.40.0):** two drones stand dormant in the Barracks. Taking the recording wakes them
  and releases two strongboxes there (the rarest pool on the floor), shown as an optional objective line.
  Shooting a sleeper wakes them early, but the strongboxes still wait for the recording. The exit corridor
  stays clear: extracting never requires entering. Telemetry: `deadair_barracks_wake {reason}`,
  `deadair_strongbox`, pickups with room `strongbox`.
- **The recording at home (2.41.0):** the first time the recording comes home it plays on the base before any
  New find card: a reel-to-reel card (shared `overlay()`), the reel's contents line by line with quiet Morse
  beeps when sound is on, then BIT's reaction and a lead, BADGER. Replay from the Mission panel. The copy lives
  in `data/dead-air-recording.js` for the owner to edit (canon: signals, not a voice; no answer). State:
  `S.missions.dead_air.played`, `.lead`.

## Not in PR 1

Pre-raid BIT lead at home, new GLB props, a raid clock.
