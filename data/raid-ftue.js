// Scripted, first playable raid only. Every coordinate is room-relative.
var RAID_FTUE_ROOT = typeof window !== 'undefined' ? window : globalThis;
RAID_FTUE_ROOT.DATA = RAID_FTUE_ROOT.DATA || {};
RAID_FTUE_ROOT.DATA.raidFtue = Object.freeze({
  earlyLoot:{minCratesPerRoom:2,maxCratesPerRoom:3,
    spots:[{x:1.3,z:-2.2},{x:3.8,z:2.8},{x:-3.8,z:0}],
    supplies:[{item:'scrap_alloy',quantity:2},{item:'cable',quantity:1},{item:'salvage_crate',quantity:1}]},
  // Graff playtest (Dec 2026): one thing at a time across three rooms -- run, shoot, pick up, extract.
  // Positions are {f,s} in a room's own frame: f points along the route (away from the previous room,
  // toward the next), s is the side axis. Room 1 is empty, room 2 holds one unaware grunt whose kill
  // drops the alloy, room 3 holds the node and the exit. No exit in the room the player starts in.
  opening:{
    rooms:3,
    start:{f:-3.4,s:0},
    solo:{f:2.4,s:.6},drop:{item:'scrap_alloy',quantity:2},
    node:{f:.4,s:-2.4},exit:{f:3,s:1.2},
    // The rest of the old FTUE haul (cable, salvage for the first build) lies in room 3.
    pickups:[{item:'cable',quantity:1,f:-1.6,s:2.6,source:'LOOSE CABLE'},{item:'salvage_crate',quantity:1,f:-2.2,s:-3.6,source:'SALVAGE'}],
    graceMs:5500,detectRadius:3.2,enemyCooldownMs:3600,
    soloHealth:1,soloSpeed:.18,
  },
  // BIT is met in the bunker only after extraction.
  attempts:[
    {damageMul:1,healthMul:1,speedMul:1,minHealth:0,minTimeMs:0,line:''},
    {damageMul:.5,healthMul:.75,speedMul:.8,minHealth:0,minTimeMs:0,line:''},
    {damageMul:.25,healthMul:.5,speedMul:.6,minHealth:1,minTimeMs:1000,line:''},
  ],
});
