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
    // DEAD AIR 2 (Dec 2026): two optional side rooms. Ammunition storage leans to equipment, the barracks to
    // common salvage. Still weights, never a promise.
    ammo:     Object.freeze({salvage_crate:4, scrap_alloy:3, power_cell:2, scout_rig:1, smg_vector:1, shotgun_breach:1, rifle_marksman:.5}),
    barracks: Object.freeze({scrap_alloy:4, polymer_plate:3, cable:3, fuse:2, salvage_crate:2, encrypted_drive:1}),
    // The high-risk salvage (prompt stage E): rarer than anything else on the floor, one roll per strongbox.
    strongbox: Object.freeze({data_core:3, encrypted_drive:3, ai_fragment:2, neural_core:1, rebirth_shard:.5}),
  }),
  // Encounter: shield turret guarding the Radio Room door, fed by the Workshop generator.
  // visualScale: the floor's boss reads bigger than the operator (it was half his size on screen, Robert: "vek");
  // radius grows with it so shots and bodies meet the model the player sees. menace: coral optic that flares on
  // the warning and the burst. health 10 (was 3): it fell to one shot from behind; now the flank takes several shots (docs/GAME-notes.md).
  turret: Object.freeze({health:10, visualScale:1.75, radius:.8, menace:true}),
  generator: Object.freeze({health:2}),
  patrol: Object.freeze({health:2}),
  // The ammunition storage keeper: one patrol between the shelves.
  storageGuard: Object.freeze({health:2}),
  // Barracks: dormant drones on their racks. Taking the recording wakes them (and so does shooting one) and
  // releases the strongbox. Extracting stays possible without ever entering.
  barracks: Object.freeze({sleepers:2, health:3, strongboxes:2}),
  // Environmental clue: walking within `radius` metres shows the note and BIT's line once per raid.
  clueRadius: 1.9,
  // How close the player must come to the recording for "objective seen" telemetry.
  seenRadius: 6,
});
