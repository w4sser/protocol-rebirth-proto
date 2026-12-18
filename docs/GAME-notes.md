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

### Second pass (2.41.2): see it, and make it last

Two defects found in the first pass, fixed together on Robert's go.

- **It hid under the fire stick on entry.** Walking in through the west door, the turret's ground point sat under `#aim-stick` (844x390) or at the right edge behind it (667x375). Fix: `nodspel/boss-camera.js` leans the camera goal toward a living `menace` enemy within 11 m, 65 % of the distance, capped at 6.5 m (`data/raid-camera.js` `bossLead`). It eases in with the normal follow rate and lets go when the boss dies.
- **One shot from behind killed it.** The unaware flank bonus did all 3 health in one hit. Fix: `turret.health: 10`.

| Same seed, real mouse input | Before (2.41.1) | After (2.41.2) |
| --- | --- | --- |
| Entry, 844x390: turret on screen / covered by | x 728 / AIM stick | x 541 / nothing |
| Entry, 667x375 | x 627, right edge behind AIM | x 445, edge of BIT button, fully visible |
| Run A, wrong way (front, shield up) | blocked, player -12 % | blocked, player -12 % |
| Run B, intended (generator, then back) | 1 shot | 7 shots (10, 7, 5, 4, 3, 2, 1, 0) |
| Page errors | none | none |

Captures: [docs/captures/dead-air-turret-2/](captures/dead-air-turret-2/).

### Next visible defect, cheapest fix

- On the narrowest phone (667x375) the BIT/DASH column sits mid-screen, so the turret still touches the BIT button edge. Cheapest test: nudge the BIT/DASH column right on narrow screens, or let the lead also pull a little along z.
- The camera lead works through walls: standing at the Radio Room door it already leans toward the turret behind you. Fine for one boss; add a same-room check if a second boss arrives.

### Parked, after the playtest (Joakim Achrén via Robert, 18 Dec 2026)

The open web is the main platform: a new player from a link should be in a raid within 30 s and feel real game quality. Subscription, expansions and user acquisition are future tracks to note after the playtest, not to build now.
