# DEAD AIR — gameplay vertical slice

Owner brief: "Protocol Rebirth — Gameplay Vertical Slice: DEAD AIR" (16 Dec 2026). One authored raid that proves
*observation, preparation, a tactical encounter, a discovery and a risky trip home*. This file records the review of
existing systems (brief §11), the conflicts found, the decisions taken and what PR 1 contains.

## Decisions (Robert, 16 Dec 2026)

- **Entry:** a choice in Raid Prep (the Mission panel), after the FTUE, Bunker only. Remembered on the device
  (`pr.mission`). Deterministic test entry: `nodspel/?mode=deadair&seed=<seed>&debug=1`.
- **Built on the INFILTRATE floor registry, with the normal loadout.** DEAD AIR registers as an authored floor
  (`nodspel/dead-air-level.js`) so it reuses the objective line, guide chevrons (provisional, see Navigation below) and
  the extraction beam (now a Final Stand, see below). It is not a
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
- **The recording at home (2.41.2):** the first time the recording comes home it plays on the base before any
  New find card: a reel-to-reel card (shared `overlay()`), the reel's contents line by line with quiet Morse
  beeps when sound is on, then BIT's reaction and a lead, BADGER. Replay from the Mission panel. The copy lives
  in `data/dead-air-recording.js` for the owner to edit (canon: signals, not a voice; no answer). State:
  `S.missions.dead_air.played`, `.lead`.

## DEAD AIR 3 (20–21 Dec 2026)

Status labels: **OWNER-APPROVED**, **CURRENT IMPLEMENTATION**, **EXPERIMENT**, **PROPOSAL**. See [design-decisions.md](design-decisions.md#december-2026-consistency-pass-21-december-2026).

- **Less loot, worth more (2.42.0; OWNER-APPROVED, Graff playtest):** there are 5 room caches instead of 13. Each room with a threat in it has one marked cache (Workshop, Relay, Radio, Barracks, Ammo), and the Approach has none. The pools lean to uncommon and rare parts (`data/raid-dead-air.js` `crates`, `lootPools`). There is one ammo pack fewer. Strongboxes and the recording are unchanged. Commons are announced quietly everywhere since 2.46.0 (`DATA.lootFeel`).
- **Turret phase 2 and wreck cache (2.43.0; OWNER-APPROVED):** at or below half health the turret overloads. It fires 5-shot salvos, recovers in 1.8 s and turns faster. Every salvo ends with a shell on the player's spot: a coral ring with a 1.4 s fuse, and the shell never hurts the turret. Its wreck always drops one cache rolled from the strongbox pool (`turret.overload`, `turret.dropPool`). Run log: `deadair_turret_overload`, `deadair_turret_drop`.
- **Hall patrol (2.44.0; OWNER-APPROVED, tempo):** one grunt walks the Hall so the first fight comes within seconds of control (`hallPatrol.count`, 0 turns it off).
- **Final Stand (2.45.0; OWNER-APPROVED 20 Dec 2026, Graff's idea):** CURRENT IMPLEMENTATION:
  - **When it starts:** the first time the player enters the always-open exit beam, **whether or not the recording is carried**. The first wave and "HOLD THE BEAM · THEY'RE COMING" come at once.
  - **The hold:** 18 s inside the beam (`finalStand.holdMs`). Outside the beam the fill drains at 8 % of the hold per second (`decayPerSec`). It is cancelled only when it is empty and the player is outside.
  - **Waves:** three waves of one-hit grunts (`health: 1`), at 0, 35 and 70 % of the hold (2, 2 and 3 grunts). They come from the barracks link and the hall corridor (`DA_STAND_SPAWNS`), with "MORE INCOMING" for each later wave.
  - **On screen and in the log:** the exit caption reads "HOLD THE BEAM n %" and the hold ring fills. Since 2.54.3 the countdown is one slim row at the top edge and replaces the EXTRACT box and objective pill during the stand, so the waves stay visible (Robert, 22 Dec 2026). Run log: `deadair_stand_start`, `deadair_stand_wave`. Generic support lives in `nodspel/depth-raid.js` (`level.finalStand`, `depthExtractProgress`).
  - **Leaving without the recording:** extracting early (abandoning the objective) also takes the full Final Stand.
- **Harder, and enemies press once they see you (2.55.0; asked for by Robert 22 Dec 2026):** every hit x1.4
  (`damageMul`), patrols and keeper 3 health, sleepers 4, turret 14 and a shorter phase 2 recovery (1.5 s). The
  stand's waves are 4, 5 and 7 rushers at 0, 25 and 50 %, and they run 0.6 s after they appear instead of 3 s.
  What an awake enemy does (all raids except FTUE, intro and INFILTRATE) is in `data/raid-aggression.js`: it chases
  faster and through doorways, circles, tracks its aim until 450 ms before a three-bullet burst, calls the others in
  its sight and does not freeze when you enter a new room. Detection and the 1 s warnings are unchanged. Compare
  versions with `node tools/difficulty-bots/dead-air.mjs`.
- **PROPOSAL (experiment, not built):** arm the Final Stand only once the recording is carried. Before that, the exit would use the ordinary short walk-in. Owner decision needed.
- **Ordinary raids are unchanged:** voluntary, short, cancellable walk-in extraction with no forced wave (D2.1–D2.3, `data/raid-depth.js` `extractCountdownMs: 800`). Only DEAD AIR sets `level.finalStand`.
- **Navigation (CURRENT IMPLEMENTATION, provisional):** the guide chevrons toward the objective (`nodspel/infiltrate-fx.js`, floor-anchored since 2.43.1) go against [art-direction.md](art-direction.md) rule 4 (no world-space UI arrows). They are provisional guidance for testing. PROPOSAL: an arrow-free variant that guides with light pools, landmarks and BIT, with chevrons only after a stall. Compare it in the run log.

## Not in PR 1

Pre-raid BIT lead at home, new GLB props, a raid clock.
