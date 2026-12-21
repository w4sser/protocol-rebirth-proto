# Shooting experiments (December 2026)

**Status: EXPERIMENTS awaiting mobile playtesting. No scheme has been selected.**

Robert and Magnus (20 December 2026) said that drag-aim "feels like a rail shooter": the aim assist picks the target for you. Robert asked for four schemes that can be compared on a phone. This file records what each scheme does in the build (`2.51.0`). It does not say which should win. Decision context: [design-decisions.md C1](design-decisions.md#c1--combat-feedback-versus-combat-mechanics-clarifies-m41-21-december-2026).

## How to switch

Go to Paused / Settings > **Aim**. The choice is stored per device (`localStorage` `pr.aimMode`) and the default is **Classic**. Logic lives in `nodspel/aim-mode.js`, wiring in `nodspel/game.mjs`, and tuning in `data/raid-combat.js`.

## The four schemes

| Scheme | How a shot happens | Skill expressed | Tuning | Status |
|---|---|---|---|---|
| **Classic** | A tap auto-aims at a target. Drag and release fires with aim assist and light homing. | Timing and movement | `RULES.weapon` assist and homing fields (`nodspel/levels.js`), `DATA.raidCombat.tapSpreadMul` | Shipped baseline |
| **Focus cone** | Hold the aim stick and a cone narrows from 14° to 1.2° over 0.65 s while you stand still; moving widens it again (full run: back to 14° in 0.5 s, small steps slower; since 2.53.0). A release fires inside the cone with **no assist and no homing**. At 95 % focus or more the shot is **focused**. A tap does not fire. | Target choice, patience, positioning | `DATA.raidCombat.focus` | Experiment |
| **Auto** | Moving never fires. Standing still for 150 ms fires at the nearest awake enemy in range and line of sight, at the weapon's rate. The aim stick does nothing. | Where and when to stand | `DATA.raidCombat.autoFire` | Experiment |
| **Echo** | A 22° cone is always drawn on your facing. Any awake enemy inside it, in range and in line of sight, is fired at, walking or not. You aim by moving and turning. | Movement and facing | `DATA.raidCombat.echo` | Experiment |

Auto and Echo never fire at sleeping or dormant enemies or at generators. Keep in mind that both schemes take away the player's choice *not* to shoot. That matters for the emerging fantasy, "Vulnerable by default. Powerful by being clever.", and for stealth, so the playtest should check it.

## Designed mechanics (not cosmetic feedback)

M41's honest-feedback rule is unchanged: feedback only ever shows a real outcome. The effects below are **mechanics that Robert asked for**. They are written as rules and tuned in `data/`, and each gives honest feedback for what really happened.

| Mechanic | Rule | Where it applies | Status |
|---|---|---|---|
| Focused-shot damage | A focused hit deals ×2 damage (`focus.critDamageMul`) | Focus cone only | Experiment (owner request 20 Dec 2026) |
| Stagger | A focused hit that does not kill breaks the windup; the enemy holds fire for 0.45 s (`focus.staggerMs`) | Focus cone only | Experiment (owner request 20 Dec 2026) |
| Knockback | A focused hit that does not kill pushes the enemy back 0.6 m, stopped by walls (`focus.critKnockback`) | Focus cone only | Experiment (owner request 20 Dec 2026) |
| Penetration | A shot that kills flies on to the next enemy, up to 3 enemies in all. A focused shot also passes enemies it does not kill, at ×0.5 damage per enemy passed. Pellets and ricochets never pierce. | **All schemes** | Owner-approved for playtest, live (21 Dec 2026) |

The feedback tied to these mechanics is real: the bone-white focus glow, the haptic tick at full focus, the 90 ms focused-hit hitstop, the "×2"/"×3" multi-kill tag with its 110 ms hitstop, and the heavier shake. The multi-kill tag appears only for real kills from one shot.

## What to record in the playtest

Play DEAD AIR once per scheme on a phone: the hall patrol, the turret's overload phase and the Final Stand.

Note for each run:
- misread hits or misses
- unfair-feeling deaths
- whether the player chose *not* to fight
- multi-kills (`multi_kill` in the run log)
- frame pacing (Performance log)

## Open (owner decisions)

- Which scheme, or which combination of schemes, becomes the default. For example, weapon-specific schemes.
- Whether M41's wording on stagger and knockback should be amended for the scheme that wins.
- Whether penetration stays global or becomes a weapon trait.
