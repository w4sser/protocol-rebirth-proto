// DEAD AIR (gameplay vertical slice, Dec 2026): one authored Bunker raid with two Hero Rooms
// (Workshop, Radio Room), a shielded turret + patrol in front of the Radio Room and one mission item,
// the magnetic recording. Opt-in from Raid Prep after the FTUE. Layout lives in nodspel/dead-air-level.js;
// every tuning value lives here.
var RAID_DEAD_AIR_ROOT = typeof window !== 'undefined' ? window : globalThis;
RAID_DEAD_AIR_ROOT.DATA = RAID_DEAD_AIR_ROOT.DATA || {};
RAID_DEAD_AIR_ROOT.DATA.raidDeadAir = Object.freeze({
  missionId: 'dead_air',
  missionItem: 'dead_air_tape',
  // Room identity steers loot probabilities, never a guaranteed material (core-meta-commerce.md).
  // Each crate rolls one item from its room's weights, seeded by the raid seed.
  lootPools: Object.freeze({
    approach: Object.freeze({scrap_alloy:4, cable:3, fuse:2, polymer_plate:1}),
    workshop: Object.freeze({servo:4, scrap_alloy:4, hydraulic_component:2, fuse:2, polymer_plate:2, cable:1}),
    relay:    Object.freeze({power_cell:3, cable:3, fuse:2, circuit_board:1}),
    radio:    Object.freeze({circuit_board:4, cable:3, transmitter:2, memory_module:2, optical_sensor:1}),
  }),
  // Encounter: shield turret guarding the Radio Room door, fed by the Workshop generator.
  turret: Object.freeze({health:3}),
  generator: Object.freeze({health:2}),
  patrol: Object.freeze({health:2}),
  // Environmental clue: walking within `radius` metres shows the note and BIT's line once per raid.
  clueRadius: 1.9,
  // How close the player must come to the recording for "objective seen" telemetry.
  seenRadius: 6,
});
