// How hard enemies press once they have SEEN you (Robert, 22 Dec 2026: "we have to make it harder and the enemies
// should be more aggressive once they've spotted you"). Nothing here makes them notice you sooner on their own:
// sight cones, detection range and the 1 s "!" are unchanged. FTUE and intro raids, INFILTRATE's stealth guards,
// swarm rushers and stationary shooters (guard, turret) do not use it.
var RAID_AGGRESSION_ROOT = typeof window !== 'undefined' ? window : globalThis;
RAID_AGGRESSION_ROOT.DATA = RAID_AGGRESSION_ROOT.DATA || {};
RAID_AGGRESSION_ROOT.DATA.raidAggression = Object.freeze({
  // Chase: never slower than chaseMin m/s once awake (the operator runs 3.9), otherwise walk speed x chaseMul.
  chaseMul: 1.25, chaseMin: 2.2, chaseMax: 2.9,
  // How far away they keep coming (was 14 m), and how close they push (x their normal standoff).
  leash: 24, standoffMul: .8,
  // Between shots they circle instead of standing still: share of chase speed, and how long before they turn.
  strafeMul: .55, strafeMs: 1500,
  // With no room to circle (a doorway) they step in instead, down to pressInM. Closer than backOffM they give ground.
  pressInM: 1.7, backOffM: 1.4,
  // Time between shots, x the normal cooldown. The warning before each shot is NOT shortened.
  cooldownMul: .7,
  // Grunts keep aiming during the warning and lock this long before the shot (the drawn line follows, then
  // freezes). At the lock they lead a running operator by leadMul of the bullet's flight, at most leadMaxM metres.
  // Standing still or running straight on gets you hit; changing direction after the lock does not.
  lockMs: 450, leadMul: .6, leadMaxM: 1.1,
  // They walk in while they aim (share of chase speed), until the line locks.
  aimWalkMul: .6,
  // Grunts fire a short burst along the locked line instead of one bullet: degrees off the line per bullet, time
  // between bullets, and damage per bullet x the old single shot. A clean dodge avoids all of it.
  burstDegrees: Object.freeze([0, -4, 4]), burstGapMs: 110, burstDamageMul: .5,
  // The one who spots you calls the others: awake, mobile enemies within callRadius with a clear line to the caller.
  // They get callMs of "!" first. A called enemy does not call on, so one mistake wakes a room, not the floor.
  callRadius: 9, callMs: 700,
  // How often a chaser looks for its way (ms), and how long it keeps to the doorways after a corner stopped it.
  routeMs: 250, wedgedMs: 900,
});
