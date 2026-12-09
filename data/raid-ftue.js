// Scripted, first playable raid only. Every coordinate is room-relative.
var RAID_FTUE_ROOT = typeof window !== 'undefined' ? window : globalThis;
RAID_FTUE_ROOT.DATA = RAID_FTUE_ROOT.DATA || {};
RAID_FTUE_ROOT.DATA.raidFtue = Object.freeze({
  earlyLoot:{minCratesPerRoom:2,maxCratesPerRoom:3,
    spots:[{x:1.3,z:-2.2},{x:3.8,z:2.8},{x:-3.8,z:0}],
    supplies:[{item:'scrap_alloy',quantity:2},{item:'cable',quantity:1},{item:'salvage_crate',quantity:1}]},
  // Graff playtest (Dec 2026): one thing at a time across three rooms -- move, shoot, find the
  // hostile, find BIT, extract. Positions are {f,s} in a room's own frame: f points along the route
  // (away from the previous room, toward the next), s is the side axis. Room 1 is empty (the move
  // and shoot popups), room 2 holds one unaware guard, room 3 holds dormant BIT and the exit. BIT is
  // picked up with the node hold and opens the exit. No loot: the Core's alloy is topped up on the
  // first extraction (app.js), and there is no exit in the room the player starts in.
  // Played when the player picks dormant BIT up in room 3 (Dec 2026): the cold open's wake moment,
  // moved into the raid. Same art and lines as the base cold open, which is then skipped.
  bitWake:{
    lines:["You're… back?","You're late… but you're back.","Somewhere past the dark, the Rebirth Core is still waiting."],
    voice:'youre-back',button:'CONTINUE',
    backdrop:'../assets/production/coldopen/bunker-discovery-arch-v1.webp',bit:'../assets/production/coldopen/bit-coldopen-v1.webp',
  },
  opening:{
    rooms:3,
    start:{f:-3.4,s:0},
    solo:{f:2.4,s:.6},
    bit:{f:.4,s:-2.2},exit:{f:3,s:1.2},
    pickups:[],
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
