// DEAD AIR (gameplay vertical slice, Dec 2026): one authored Bunker raid with two Hero Rooms
// (Workshop, Radio Room), a shielded turret + patrol in front of the Radio Room and one mission item,
// the magnetic recording. Opt-in from Raid Prep after the FTUE. Layout lives in nodspel/dead-air-level.js;
// every tuning value lives here.
var RAID_DEAD_AIR_ROOT = typeof window !== 'undefined' ? window : globalThis;
RAID_DEAD_AIR_ROOT.DATA = RAID_DEAD_AIR_ROOT.DATA || {};
RAID_DEAD_AIR_ROOT.DATA.raidDeadAir = Object.freeze({
  missionId: 'dead_air',
  missionItem: 'dead_air_tape',
  // Harder overall (Robert 22 Dec 2026: "we have to make it harder"). His two logged raids took 85 and 48 damage of
  // 100 health with a medkit and kill heals, and never came close to dying. damageMul scales every enemy hit here.
  // How the enemies press once they see you is data/raid-aggression.js.
  damageMul: 1.4,
  // Room identity steers loot probabilities, never a guaranteed material (core-meta-commerce.md).
  // Each crate rolls one item from its room's weights, seeded by the raid seed.
  // Less loot, worth more (Graff playtest, Robert 19 Dec 2026: "so much loot that you stop caring"): 13 room
  // crates became 5, one guarded cache per room that has a threat in it, and their pools lean to uncommon and
  // rare parts. The approach (no threat) has none. The strongboxes and the turret's drop stay the jackpots.
  crates: Object.freeze({approach:0, workshop:1, relay:1, radio:1, barracks:1, ammo:1}),
  lootPools: Object.freeze({
    approach: Object.freeze({scrap_alloy:4, cable:3, fuse:2, polymer_plate:1}),
    workshop: Object.freeze({hydraulic_component:4, power_relay:2, servo:2, polymer_plate:1}),
    relay:    Object.freeze({power_cell:4, power_relay:2, circuit_board:1}),
    radio:    Object.freeze({transmitter:3, memory_module:3, optical_sensor:2, circuit_board:1}),
    // DEAD AIR 2 (Dec 2026): two optional side rooms. Ammunition storage leans to equipment, the barracks to
    // salvage (its strongboxes are the real prize). Still weights, never a promise.
    ammo:     Object.freeze({salvage_crate:2, power_cell:2, scout_rig:1, smg_vector:1, shotgun_breach:1, rifle_marksman:.5}),
    barracks: Object.freeze({salvage_crate:3, polymer_plate:2, power_cell:2, encrypted_drive:1}),
    // The high-risk salvage (prompt stage E): rarer than anything else on the floor, one roll per strongbox.
    strongbox: Object.freeze({data_core:3, encrypted_drive:3, ai_fragment:2, neural_core:1, rebirth_shard:.5}),
  }),
  // Encounter: shield turret guarding the Radio Room door, fed by the Workshop generator.
  // visualScale: the floor's boss reads bigger than the operator (it was half his size on screen, Robert: "vek");
  // radius grows with it so shots and bodies meet the model the player sees. menace: coral optic that flares on
  // the warning and the burst. health 10 (was 3): it fell to one shot from behind; now the flank takes several shots (docs/GAME-notes.md).
  // 14 since 22 Dec 2026 (10 before).
  turret: Object.freeze({health:14, visualScale:1.75, radius:.8, menace:true,
    // Boss phase 2 (Robert 19 Dec 2026: "the boss was a bit more fun but still easy"). At or below `atFraction` of
    // its health the turret overloads: longer salvos, a shorter recovery, a faster turn, and after every salvo it
    // lobs a shell at where the player stands (coral ring, `fuseMs` to leave it). The recovery window, the moment
    // to flank, now has a ring in it. Its own shells never hurt it.
    overload: Object.freeze({atFraction:.5, burstShots:5, recoveryMs:1500, turnRadPerSec:2.4, lob:true, fuseMs:1400, radius:2}),
    // Reward: its wreck always leaves one cache rolled from the strongbox pool (still a roll, never a fixed material).
    dropPool:'strongbox'}),
  generator: Object.freeze({health:2}),
  // 3 (was 2): a shot at one that has not seen you still drops it (x3), a fight in the open takes three hits.
  patrol: Object.freeze({health:3}),
  // The ammunition storage keeper: one patrol between the shelves.
  // Tempo (Robert 20 Dec 2026, vs Magnus' prototype: first fight 7 s in, ours 15 s). One grunt walks the hall,
  // the first room past the approach corridor, so the first fight lands within ~5 s of control. 0 turns it off.
  hallPatrol: Object.freeze({count:1}),
  // Final stand (Graff's idea, Robert 20 Dec 2026): the raid used to end with a quiet walk to the beam. Now the
  // extract is held: stand in the beam for `holdMs` while grunts pour in from the barracks link and the hall
  // corridor, one wave at each `at` fraction of the hold. Stepping out does not reset it; the fill drains at
  // `decayPerSec` (fraction per second) until you step back in. One-shot grunts: pressure, not a wall.
  // Stand v2 (Robert playtest 21 Dec 2026: "slow boring enemies, no cool ending, unclear how long and whether I
  // can step out"). Waves are fast one-hit RUSHERS (swarm routing), more each wave: a rush to mow down (pierce:
  // line them up). They exist from level build, hidden and inactive, so their shaders warm with everything else.
  // When the hold completes the beam flares and drops every rusher still standing; finaleMs later you are out.
  // emergeMs: how long a rusher stands (untouchable) at its spawn before it runs. It was the general 3 s arrival
  // grace, so a wave idled for a sixth of the hold. 22 Dec 2026: 600 ms, a little faster, one more per wave.
  finalStand: Object.freeze({holdMs:18000, decayPerSec:.08, health:1, finaleMs:1600, rusherSpeed:3.6, emergeMs:600,
    waves:Object.freeze([Object.freeze({at:0,count:4}),Object.freeze({at:.25,count:5}),Object.freeze({at:.5,count:7})])}),
  storageGuard: Object.freeze({health:3}),
  // Barracks: dormant drones on their racks. Taking the recording wakes them (and so does shooting one) and
  // releases the strongbox. Extracting stays possible without ever entering.
  barracks: Object.freeze({sleepers:2, health:4, strongboxes:2}),
  // Environmental clue: walking within `radius` metres shows the note and BIT's line once per raid.
  clueRadius: 1.9,
  // How close the player must come to the recording for "objective seen" telemetry.
  seenRadius: 6,
});
