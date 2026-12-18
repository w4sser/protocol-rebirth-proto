// Shared orthographic camera geometry for rendering and spawn visibility checks.
var RAID_CAMERA_ROOT = typeof window !== 'undefined' ? window : globalThis;
RAID_CAMERA_ROOT.DATA = RAID_CAMERA_ROOT.DATA || {};
RAID_CAMERA_ROOT.DATA.raidCamera = Object.freeze({
  halfHeight: 6,
  near: .1,
  far: 100,
  offset: { x: 17, y: 23, z: 17 },
  targetOffsetZ: -1,
  followRate: 6,
  // A menacing boss (DEAD AIR turret) pulls the camera toward itself while the player is within range, so its
  // warning is never drawn under the right-hand controls (nodspel/boss-camera.js, docs/GAME-notes.md).
  bossLead: Object.freeze({ range: 11, fraction: .65, maxShift: 6.5 }),
});
