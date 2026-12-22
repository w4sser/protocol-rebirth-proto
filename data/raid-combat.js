// PR1 combat experiment. Shared by simulation and previews, including level one.
var RAID_COMBAT_ROOT = typeof window !== 'undefined' ? window : globalThis;
RAID_COMBAT_ROOT.DATA = RAID_COMBAT_ROOT.DATA || {};
RAID_COMBAT_ROOT.DATA.raidCombat = Object.freeze({
  // Short archetype warnings are clamped to RULES.encounters.telegraphMs at runtime.
  telegraphs:{gruntMs:600,sentryMs:1200,sentryLockMs:300,sentryRecoveryMs:2000,
    chargerMs:800,chargerRange:6,chargerSpeed:12,turnRadPerSec:2,enemyRadius:.48,collisionEpsilon:.001,chargerStunMs:1200,chargerCooldownMs:2000,
    lineOpacity:.85,lineTrackOpacity:.4,shieldDimOpacity:.18,shieldBrightOpacity:.7,shieldRadius:1.6,arcSegments:32,floorHeight:.12},
  weakSides:{backHalfAngleDeg:60,flankMultiplier:2,unawareMultiplier:3,markerMs:400},
  coverLeanReach:.9,
  enemyHitboxMargin:1.12, nearMissRadius:1.2,
  // Tap selects only the initial direction; minimum base cone also covers zero-spread Basic.
  tapSpreadMul: 1.5,
  tapMinSpreadDegrees: 3,
  tapRangeMul: 0.8,
  movingAssistAngleDegrees: 7,
  movingAssistWidth: 0.7,
  movingHomingDegreesPerSecond: 30,
  // Controls feel (Robert, 14 Dec 2026: "not every shot goes off"). A release that lands while the
  // weapon is between shots or reloading is held this long and fires the moment the weapon is ready,
  // instead of being dropped.
  shotBufferMs: 200,
  movementEpsilon: 0.000001,
  // Shooting test 1, the focus cone (Robert / Magnus, 20 Dec 2026: drag-aim "feels like a rail shooter", the aim
  // assist picks the target for you). In Focus mode, holding the aim stick narrows a cone from maxSpreadDeg to
  // minSpreadDeg over focusMs while you stand still. Release fires inside the cone with NO aim
  // assist. At critAt or more of full focus the shot is a focused hit: damage x critDamageMul. A tap (no drag)
  // does not fire in Focus mode (Robert: tap hit too well). Switch in Paused / Settings > Aim.
  // Moving spreads it again (Robert, 21 Dec 2026: "the cone should get wider when I move"): above moveDeadzone of
  // full run speed (fullMoveSpeed m/s) the focus drains, at full speed from full focus to none in moveSpreadMs,
  // slower for small steps. Standing still is how you get the narrow cone and the focused hit.
  focus: Object.freeze({maxSpreadDeg:14, minSpreadDeg:1.2, focusMs:650, critAt:.95, critDamageMul:2,
    fullMoveSpeed:3.9, moveDeadzone:.15, moveSpreadMs:500, spreadColor:'#e0906a',
    // Shooting test 3, impact (20 Dec 2026): a focused hit that does not kill shoves the enemy harder and staggers
    // it back critKnockback metres (its windup is broken, it cannot fire for staggerMs), with a longer hitstop and a heavier shake.
    critKnockback:.6, staggerMs:450, hitstopMs:90, shake:Object.freeze({distance:.2, ms:160})}),
  // Shooting test 2, Auto (Archero / Survivor.io style, 20 Dec 2026): moving never fires; standing still for settleMs
  // fires at the nearest awake enemy in range and line of sight, at the weapon's own rate. The aim stick does nothing.
  autoFire: Object.freeze({settleMs:150}),
  // Shooting test 4, Echo (Bullet Echo style, Magnus' current controls, 20 Dec 2026): the weapon fires on its own
  // whenever an awake enemy is inside the visible cone in front of you, walking or not. You aim by moving and
  // turning (the aim stick only turns you). The cone is always drawn and brightens when something is in it.
  echo: Object.freeze({coneHalfDeg:22}),
  // Pierce (Robert 21 Dec 2026, for swarms: line them up in a corridor and drop several with one shot).
  // Kill-through: a shot that kills its enemy keeps flying to the next one, up to maxTargets enemies in all
  // (tough enemies still stop it). A FOCUSED shot pierces even enemies it does not kill, its damage scaled by
  // focusFalloff per enemy passed. Two or more kills from one shot is a multi-kill: "xN", a longer hitstop
  // and a heavier shake. Pellets and ricochets never pierce.
  pierce: Object.freeze({maxTargets:3, focusFalloff:.5, multiKillHitstopMs:110, multiKillShake:Object.freeze({distance:.22, ms:180})}),
  turretFanDegrees: [-15, 0, 15]
});
