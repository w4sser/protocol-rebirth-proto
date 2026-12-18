# GAME notes

Working notes for [GAME.md](GAME.md). One section per fight or moment we work on.

## DEAD AIR turret (the floor's boss)

The shield turret on the Radio Room door in the Relay Hall (`nodspel/dead-air-level.js`, docs/dead-air.md).

### The five lines

1. **Fantasy.** I walk into a hall owned by a machine that is clearly bigger and meaner than me, and I take it apart by being smarter than it.
2. **Decision.** Trade shots with its shielded front, cut its power in the Workshop first, or slip round to its back between bursts (EMP and the fuel drums are the side options).
3. **Signal.** The coral eye swells and pulses during the warning and flares on every shot; the blue arc flashes when my shot is blocked; the arc is gone after the generator dies.
4. **Recovery.** One burst costs 12 % health and is followed by a 2.6 s recovery: step behind the cover lines, reposition, try again without restarting the raid.
5. **Proof.** Same seed, two runs: (A) stand in front and shoot = every shot blocked, turret still at 3/3, I take one burst; (B) generator down, shoot from behind = turret down. If both runs end the same, the shield is fake.

### First thing that felt wrong

Played with `node scripts/shot-dead-air-turret.mjs` (real mouse input, seed `dead-air-turret`, 844x390).

**The boss is smaller than the player.** On screen the turret's model measured 56 x 57 px next to the operator's 108 x 93 px: a puck about crate height. Nothing about it said "this is the fight of the floor", and its optic is an empty node in the textured cabinet, so it had no face at all.

### Cheapest fix (2.41.1)

One cause changed: presence. No new art, $0 generation, gameplay rules untouched.

- `data/raid-dead-air.js` `turret.visualScale: 1.75` and `radius: .8` (was .48), so shots and bodies meet the model the player sees.
- `turret.menace`: a coral (`--ad` danger colour) eye mounted on the front of `turret_head`, unlit, with an additive halo that pulses on the warning and flares on each shot of the burst. It goes dark when the turret dies.
- Only the DEAD AIR turret gets this (per-enemy `visualScale`/`menace` flags); generated turrets elsewhere are unchanged.

### Tested twice in the game

| | Before | After |
| --- | --- | --- |
| Turret on screen | 56 x 57 px | 104 x 101 px (operator 108 x 93) |
| Run A, wrong way (front, shield up, 4 shots) | blocked, turret 3/3, player -12 % | blocked, turret 3/3, player -12 % |
| Run B, intended (generator, then back, 4 shots) | power cut, turret down | power cut, turret down |
| Page errors | none | none |

Same outcomes in both runs before and after, so the fix changes how the fight reads, not how it plays. Captures: [docs/captures/dead-air-turret/](captures/dead-air-turret/) (before left, after right), raw numbers in `before-log.json` / `after-log.json`.

### Next visible defect, cheapest fix

- **The turret hides under the fire button on entry** (A2-windup): coming through the west door, its warning happens bottom-right behind the AIM/BIT/DASH cluster. Cheapest test: nudge the camera target toward an aggroed boss (or move the turret one metre north), then retake A2.
- **Still only 3 health.** If it still feels weak once it reads as a boss, raise `turret.health` in the same data file and replay both runs.

### Parked, after the playtest (Joakim Achrén via Robert, 18 Dec 2026)

The open web is the main platform: a new player from a link should be in a raid within 30 s and feel real game quality. Subscription, expansions and user acquisition are future tracks to note after the playtest, not to build now.
