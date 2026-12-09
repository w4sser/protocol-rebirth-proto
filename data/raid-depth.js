// Depth Raid: walking chooses extraction or the next wing (Robert, 27 Nov 2026).
var RAID_DEPTH_ROOT = typeof window !== 'undefined' ? window : globalThis;
RAID_DEPTH_ROOT.DATA = RAID_DEPTH_ROOT.DATA || {};
RAID_DEPTH_ROOT.DATA.raidDepth = Object.freeze({
  // Prototype tuning: per-area HUD clock, ms. Index 0 = Area 1. Replaces the global 8-minute
  // round timer as the HUD clock in depth mode; the global timer keeps running underneath but
  // never fails the raid (nodspel/round.js tickRound).
  // Larger bunker (Graff playtest, Dec 2026): one more room per area and 30 % bigger rooms need more clock.
  zoneTimerMs: [120000, 130000, 160000],
  extractCountdownMs: 800,
  unclearedExtract: {scrapBonusMul:0},
  clearCache: {enabled:true, items:['cable','memory_module','encrypted_drive'], offset:2, angleStep:0.25, clearance:0.4},
  hack: {holdMs:4000, radius:1.3, visualRadius:0.8, labelHeight:4, decayPerSec:0.25, noiseRadius:12, introRadius:8, placementStep:0.5},
  extractRadius: 1.45,
  guideHudGap:20,
  // Area 3's full-clear bonus, paid on top of the existing RULES.extractScrapBonus ladder (5/10/15
  // for areas reached) -- not a replacement for it. Scaled by lootScale[zone-1] below (nodspel/
  // depth-raid.js stepDepthRaid), so clearing deeper is worth noticeably more, not just harder.
  z3ClearBonusScrap: 25,
  // Per-area difficulty ramp (PRB-9, 28 Nov 2026: Depth Raid is now the default, so the ramp has to
  // carry the whole game, not just a prototype). Area 1 stays at the base L1 numbers -- identical to
  // today's Node Raid L1 -- so the default raid isn't harder on day one. Area 2 keeps the v2.28.61
  // moderate bump. Area 3 is a noticeable step up: regular fillers plus HP/damage scaled on top of
  // the stitched L2/L3 layouts, applied by applyDepthAreaScale() at level generation (nodspel/depth-
  // level.js) -- code reads this array by index, so adding a 4th+ area only needs a new entry here.
  areaScale: Object.freeze([
    Object.freeze({enemyCountAdd: 0, healthMul: 1,    damageMul: 1}),
    Object.freeze({enemyCountAdd: 2, healthMul: 1.25, damageMul: 1.15}),
    Object.freeze({enemyCountAdd: 4, healthMul: 1.7,  damageMul: 1.45}),
  ]),
  // Per-area loot ramp (PRB-9, 28 Nov 2026): multiplies the quantity/value of that area's loot boxes,
  // the clear-cache item count and the extract scrap bonus -- on top of (not instead of) the DDA loot
  // multiplier (round.lootMul, nodspel/dda.js). Same indexing rule as areaScale above.
  lootScale: Object.freeze([1.0, 1.3, 1.7]),
  bitLines: {
    // PRB-9 (28 Nov 2026): new introId so a player who already saw the old opt-in intro line sees
    // this one once too -- it's the BIT intro for the now-default mode (bug-lint
    // bit-introduces-systems-first), not an edit of a line already marked seen.
    archipelagoIntroId:'depth_archipelago_pier_intro',
    archipelagoIntro:"Exit's on the pier. The next bridge is if you want to go deeper.",
    introId:'depth_default_exit_lit',
    intro:"Exit's always lit. Whether you live to reach it is your problem.",
    hackId:'depth_loud_terminal_intro',
    hack:'Stand on the terminal pad to hack. It is loud. A keycard also opens the door.',
    hackStart:'Subtle as a dropped toolbox. Expect company.',
    goDeeper:'Deeper it is. Harder toys ahead. Try not to donate them back to the floor.',
  },
});
