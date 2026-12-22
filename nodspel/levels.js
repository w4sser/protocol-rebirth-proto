import {ENEMY_TUNING,ENEMIES} from './enemies.js?v=2.55.0';
import {generateBigLevel} from './big-level.js?v=2.55.0';
import '../data/items.js?v=2.55.0';
import '../data/raid-ftue.js?v=2.55.0';
import {clearPassageProps} from './archipelago-passages.js?v=2.55.0';
import {BRIDGE_MIN_WIDTH,BRIDGE_LAND_RAIL_RECESS,bridgeMouthWidth} from './bridge-flow.mjs?v=2.55.0-bridge1-timber-v2';
import {townizeLevel} from './town-layout.js?v=2.55.0';
import {applyEncounters,ensureRearClearance,walkMap} from './encounters.js?v=2.55.0';
import '../data/raid-combat.js?v=2.55.0';
import '../data/raid-junction.js?v=2.55.0';
import '../data/raid-shelf.js?v=2.55.0';
import '../data/raid-coop.js?v=2.55.0';
// Seeded level design: dimensions, connections, cover and placement live here.
export const RULES=Object.freeze({
  earlyLoot:globalThis.DATA.raidFtue.earlyLoot,
  shooting:globalThis.DATA.raidCombat,
  intro:{tip:'BIT: Aim at the cache guard and fire. Then grab the supplies and extract.',warningMs:1000,burstShots:3,burstIntervalMs:180,recoveryMs:1600,counterOnHit:false,graceMs:0,lane:2,startZ:3.2,coverZ:.7,coverSize:1.2,guardZ:-1.8,nodeX:1.8,nodeZ:.7,supplyX:1.3,supplyZ:-2.2,supplySpacing:.85,optionalX:3.6,optionalZ:-3.4,optionalItems:['cable','scrap_alloy']},
  // v1.67 first-upgrade payoff (meta sends ?payoff=kind once). loot_cluster: >= bag capacity pickups on free floor near spawn
  // (centred offsetZ from start toward the room, `spacing` apart, `margin` from walls, `clear` from solids/objectives, pickupRadius+`startClear` from the spawn so nothing is auto-collected at t=0).
  payoff:{loot_cluster:{count:6,offsetZ:-2.4,spacing:1.4,margin:1.3,clear:1.4,startClear:0.3,items:['cable','scrap_alloy','polymer_plate','cable','scrap_alloy','salvage_crate','polymer_plate','cable','scrap_alloy','salvage_crate'],source:'BIT · BAG CACHE',notice:'Bigger bag. Grab it all.'},
    free_tool:{notice:'Fresh tool. Use it.'}},
  levels:[
    {rooms:1,nodes:1,enemies:1,enemyHealth:2,size:{w:[12,15],d:[10,14]},passage:0,partition:false,deadEnd:false,enemySpeed:.8,enemyCooldownMs:2400,enemyDamage:10,enemyWindupMs:500,firstGraceMs:5000,title:'Control Room'},
    // v2.25.1 baseline (docs/difficulty-bots.md §9): owner playtest said depths 2-3 were TOO EASY; fixed sim bots
    // extracted 94-100%. L2/L3 now hit harder (level dmgMul 1.15/1.2, which also scales encounter damagePct --
    // enemyDamage alone only reaches fallback enemies, which bunker raids barely have) and fire faster (1260/1200ms).
    // Older note: L2/L3 previously fell back to the global
    // RULES.combat defaults (22 dmg, 1400/1350ms cooldown) with no level-specific floor of their own,
    // unlike L1's explicit gentler numbers below -- a sharp, untuned cliff straight out of the FTUE's
    // forgiving curve. These give L2/L3 their own (still harder-than-L1) floor. firstGraceMs is left
    // at the RULES.combat.graceMs default (3000ms): tests/combat.test.mjs's level 2 vs 3 enemy-speed
    // comparison samples movement at a fixed t=3000ms and depends on grace already having elapsed.
    {rooms:2,nodes:2,enemies:2,enemyHealth:2,size:{w:[10,12],d:[10,12]},passage:1.8,partition:true,nodesBeyondPassage:true,deadEnd:false,enemySpeed:1.2,enemyCooldownMs:1260,dmgMul:1.15,title:'Narrow Passage'},
    {rooms:3,nodes:3,enemies:3,size:{w:[10,12],d:[10,12]},passage:2.2,partition:false,deadEnd:true,enemySpeed:2.2,enemySpawnZ:-4.1,enemyCooldownMs:1200,dmgMul:1.2,title:'Dead End'},
  ],
  // Encounters (docs/design-encounters-toolkit.md §1): one named problem per level, placed by encounters.js.
  // Every problem telegraphs >= telegraphMs (coral sight line / "!"), no single hit takes more than maxHitFraction
  // of max HP, and each has a tool solution AND a movement/timing solution. damagePct = share of max HP (area dmgMul scales it).
  // Combat pass (v1.84): levels[].enemies is still the base 1 / 2 / 3 (one per room) but AREA_RULES.extraEnemies adds seeded
  // regular bodies on top, so L1 reads simple (patrol + 1), L2 is denser with one problem, L3 has two problems and the most bodies.
  // The front-shield guard is a L2+ problem: L1 teaches a patrol (or the intro guard), never a shield.
  encounters:{
    maxHitFraction:.3,telegraphMs:1000,hintRange:9,
    // problems per area, indexed by level (L1 one, L2 one + regular enemies, L3 two)
    plan:{bunker:[['patrol'],['guard'],['swarm','shield']],archipelago:[['patrol'],['grenadier'],['swarm','shield']],town:[['patrol'],['turret'],['door','shield']]},
    // Core guard: stands by the node behind a front shield and turns slowly. Shots only count from behind / the side.
    guard:{health:2,speed:1.4,distance:2.1,frontHalfAngleDeg:70,fireHalfAngleDeg:55,turnRadPerSec:.7,warningMs:1000,burstShots:3,burstIntervalMs:180,recoveryMs:1600,damagePct:.1,counterOnHit:false},
    // Grenade thrower: stops ~5 m out, shows a coral ring on the floor where it will lob (warningMs >= 1 s), then the blast
    // lands fuseMs later. Same ring / fuse / reach as the player's Grenade (RULES.tools.defs.tool_grenade; a test pins them).
    // Solutions: kill or flank it before the lob (2 hp), or step out of the ring (2.2 s from first sign to blast).
    grenadier:{health:2,warningMs:1200,fuseMs:1000,radius:2,damagePct:.22,enemyDamage:2,knockback:1.05,cooldownMs:3200,distance:6},
    // Turret behind cover: a sentry with long reach; a visible salvo, then a long recovery window to move in.
    turret:{health:2,lane:4.4,side:2.2,fireHalfAngleDeg:180,turnRadPerSec:6,warningMs:1100,burstShots:3,burstIntervalMs:200,recoveryMs:2600,damagePct:.12,counterOnHit:false},
    shield_turret:ENEMY_TUNING.shieldTurret,
    // Patrol: a fixed back-and-forth loop with a visible sight cone. Seen = a 1 s "!" before it reacts.
    patrol:{health:2,length:5,walkSpeed:1,turnRadPerSec:3,pauseMs:700,coneRange:5.2,coneHalfAngleDeg:35,bumpRadius:.9,alertMs:1000,windupMs:1000,damagePct:.14},
    // Swarm: rushers burst out of a spawn point when the player gets close (telegraph, then a short emergence pause).
    swarm:{count:[4,5],health:2,speed:3,triggerRadius:6.5,warnMs:1000,emergeMs:2000,ring:.9,minEntry:6,damagePct:.06,cooldownMs:1400,windupMs:500},
    // Shielded node: a generator close to the node keeps the shield up until shot (or EMP'd for a few seconds).
    shield:{health:2,distance:2.5},
    // Locked door in a corridor + a keycard in a crate; the longer side passage is always open.
    door:{reach:1.7,height:1.6,thickness:.3,passageWidth:2,passageOffset:3},
    hints:{shield_turret:ENEMIES.shield_turret.hint,guard:'GUARD · FLANK IT',grenadier:'THROWER · LEAVE THE RING',turret:'TURRET · MOVE WHILE IT RECOVERS',patrol:'PATROL · STAY OUT OF ITS CONE',swarm:'SWARM · FALL BACK TO A CORRIDOR',shield:'SHIELD · BREAK THE GENERATOR',door:'LOCKED · FIND THE KEYCARD'},
    names:{shield_turret:'SHIELD TURRET',guard:'GUARD',grenadier:'THROWER',turret:'TURRET',patrol:'PATROL',swarm:'RUSHER',generator:'GENERATOR'},
    // Result-screen tip: the tool that solves the problem that killed the player.
    tips:{shield_turret:{tool:'tool_emp',text:'flank the back or use an EMP to drop its blue shield.'},grunt:{tool:null,text:'the coral line follows you, then locks. Change direction when it locks. Circle behind for Flank damage.'},
      rusher:{tool:null,text:'sidestep the charge line. Lure the charger into a wall, then attack while it is stunned.'},
      sentry:{tool:null,text:'the laser locks before firing. Move out of its line or use low cover.'},
      thrower:{tool:null,text:'leave the coral ring before the grenade lands.'},
      'Cache guard':{tool:null,text:'move out of the coral line before the burst, then fire during recovery.'},
      guard:{tool:'tool_decoy',text:'a Decoy pulls the guard off the node. Or circle behind it: the shield only covers its front.'},
      grenadier:{tool:null,text:'the coral ring shows where the blast lands. Step out of it, or take the thrower down before it lobs.'},
      turret:{tool:'tool_emp',text:'an EMP shuts the turret down for 4 s. Or run between cover while it recovers.'},
      patrol:{tool:'tool_decoy',text:'a Decoy draws the patrol away. Or sneak up behind it, outside its cone.'},
      swarm:{tool:'tool_grenade',text:'a Grenade clears a swarm. Or fall back into a corridor so they queue up.'},
      shield:{tool:'tool_emp',text:'an EMP drops the node shield for 4 s. Or shoot the generator.'},
      door:{tool:null,text:'the keycard is in a crate, or take the longer side passage.'}}},
  // Hard variants (docs/design-retention-quests.md section 5). Unlock lives in meta (S.unlocks.hard[area] + Core L3); a Hard deploy
  // sends ?hard=1. Same layout pool, remixed with the seed prefix `hard^`. Multiplies the area rules, never loosens the telegraph rules:
  // warnings stay >= 1 s and no hit exceeds encounters.maxHitFraction (encounterDamage caps it).
  // plan = encounters per level (always 2+, L3 carries the elite guard); extraEnemies add to AREA_RULES.extraEnemies.
  // lootShift blends the next tier table in; coreAsh is added to the world loot weights per level (Core Ash: Hard-only drop).
  hard:{hpMul:1.4,dmgMul:1.2,timerMul:.8,extraEnemies:[1,1,2],lootShift:true,coreAsh:[0,1.5,3],
    plan:{bunker:[['patrol','grenadier'],['guard','turret'],['swarm','shield','guard']],
      archipelago:[['patrol','grenadier'],['turret','grenadier'],['swarm','shield','guard']],
      town:[['patrol','grenadier'],['turret','guard'],['door','shield','guard']]}},
  // v1.73 start room + layout pools. Level 1 (bunker) opens in a fixed hand-built pre-war control room where BIT wakes:
  // same geometry every raid, only the loot crate (3 spots) and the closet door (lockChance, keycard at `key`) vary.
  // The closet always holds the second crate; a locked door is optional, nodes and extract never sit behind it.
  startRoom:{x:0,z:0,w:13,d:12,name:'Control Room',crateSpots:[{x:-5.2,z:-4.4},{x:5.2,z:-4.4},{x:-5.2,z:1.8}],
    lockChance:.35,key:{x:-5,z:-.4},closet:{dir:{x:1,z:0},length:3.5,width:2}},
  // Layout pools (4-6 per level, hand-authored; picked from the raid seed by layoutIdFor). Offsets are relative to the room centre.
  // rooms[i]:{w,d}; spacing/dirs (level 3) shape the route; nodes/enemies/exit/loot place the objects.
  // An authored loot spot that is blocked falls back to the seeded free-floor search.
  layouts:[
    [{id:'a',nodes:[{x:2.5,z:.7}],enemies:[{x:-2.8,z:.7}],exit:{x:0,z:-2.9}},
     {id:'b',nodes:[{x:-2.5,z:.7}],enemies:[{x:2.8,z:.7}],exit:{x:0,z:-2.9}},
     {id:'c',nodes:[{x:2,z:.7}],enemies:[{x:-2.8,z:.7}],exit:{x:-2.8,z:-3.4}},
     {id:'d',nodes:[{x:-2.5,z:.7}],enemies:[{x:2.8,z:.7}],exit:{x:2.8,z:-3.4}},
     {id:'e',nodes:[{x:2.5,z:.7}],enemies:[{x:-2.8,z:.7}],exit:{x:0,z:-4.2}}],
    [{id:'a',rooms:[{w:12,d:12},{w:11,d:11}],spacing:[16],enemies:[{x:-3.8,z:-3.9},{x:3.3,z:1.1}],exit:{x:0,z:2.9},loot:[null,{x:-4,z:1.4},{x:4,z:1.4},{x:-3.4,z:-3.4},{x:0,z:1.2},{x:3.8,z:-3.4}]},
     {id:'b',rooms:[{w:12,d:12},{w:10,d:12}],spacing:[15],enemies:[{x:3.8,z:-3.9},{x:-3.3,z:1.1}],exit:{x:-1,z:2.9},loot:[null,{x:4,z:1.4},{x:-4,z:1.4},{x:3.4,z:-3.4},{x:-2.4,z:1.2},{x:-3.8,z:-3.4}]},
     {id:'c',rooms:[{w:11,d:12},{w:12,d:11}],spacing:[16.5],enemies:[{x:-3.9,z:-3.8},{x:3.6,z:1.5}],exit:{x:1,z:2.9},loot:[null,{x:-3.6,z:2.2},{x:3.6,z:2.2},{x:-4.2,z:-3.6},{x:2.4,z:1.2},{x:4.2,z:-3.6}]},
     {id:'d',rooms:[{w:12,d:12},{w:11,d:10}],spacing:[17],enemies:[{x:3.9,z:-3.8},{x:-3.5,z:1.3}],exit:{x:0,z:2.9},loot:[null,{x:0,z:1.4},{x:-4.6,z:1.4},{x:4,z:-3.6},{x:-1.8,z:1.2},{x:-4.2,z:-3.4}]},
     {id:'e',rooms:[{w:12,d:12},{w:12,d:11}],spacing:[15.5],enemies:[{x:-3.8,z:-3.9},{x:3.2,z:1.2}],exit:{x:-1,z:2.8},loot:[null,{x:3.6,z:1.6},{x:-3.6,z:1.6},{x:-3.8,z:-3.4},{x:1.8,z:1.2},{x:3.8,z:-3.4}]}],
    [{id:'a',rooms:[{w:11,d:11},{w:11,d:11},{w:11,d:11}],dirs:[{x:1,z:0},{x:0,z:-1}],spacing:[16,16],deadEnd:{dir:{x:-1,z:0},length:5},
      nodes:[{x:2.5,z:.6},{x:-2.5,z:-.6},{x:2.5,z:.8}],enemies:[{x:-3.2,z:-4.1},{x:3.2,z:-4.1},{x:-3.2,z:-4.1}],exit:{x:0,z:2.9},loot:[null,{x:-3.6,z:3.4},{x:3.6,z:3.4}]},
     {id:'b',rooms:[{w:12,d:10},{w:10,d:12},{w:12,d:12}],dirs:[{x:0,z:-1},{x:1,z:0}],spacing:[15,17],deadEnd:{dir:{x:1,z:0},length:4.5},
      nodes:[{x:-2.5,z:.8},{x:2.5,z:-.8},{x:-2.5,z:.6}],enemies:[{x:3.4,z:-3.8},{x:-3.4,z:-4},{x:3.4,z:-4.1}],exit:{x:1.5,z:2.6},loot:[null,{x:3.8,z:3.2},{x:-3.8,z:3.2}]},
     {id:'c',rooms:[{w:12,d:11},{w:11,d:11},{w:11,d:12}],dirs:[{x:-1,z:0},{x:0,z:-1}],spacing:[17,16],deadEnd:{dir:{x:1,z:0},length:5.5},
      nodes:[{x:2.5,z:-.8},{x:2.5,z:.8},{x:-2.5,z:-.6}],enemies:[{x:-3.1,z:-3.9},{x:3.1,z:-4.1},{x:-3.1,z:-4.1}],exit:{x:-1.5,z:2.6},loot:[null,{x:-3.4,z:3.2},{x:3.4,z:3.2}]},
     {id:'d',rooms:[{w:12,d:12},{w:11,d:10},{w:10,d:10}],dirs:[{x:0,z:1},{x:1,z:0}],spacing:[18,16],deadEnd:{dir:{x:-1,z:0},length:6},
      nodes:[{x:-2.5,z:-.5},{x:-2.5,z:.9},{x:2.5,z:-.9}],enemies:[{x:3.3,z:-4},{x:3.5,z:-3.9},{x:-3.3,z:-3.9}],exit:{x:0,z:2.4},loot:[null,{x:3.6,z:3.2},{x:-3.2,z:3}]},
     {id:'e',rooms:[{w:11,d:12},{w:12,d:11},{w:12,d:10}],dirs:[{x:1,z:0},{x:0,z:1}],spacing:[15,16],deadEnd:{dir:{x:-1,z:0},length:4},
      nodes:[{x:2.5,z:.9},{x:-2.5,z:-.9},{x:2.5,z:-.5}],enemies:[{x:-3.5,z:-4},{x:3.5,z:-4},{x:-3.5,z:-3.9}],exit:{x:-1,z:2.8},loot:[null,{x:-3.8,z:3.4},{x:3.8,z:3.2}]}]],
  roomNames:['Storage','Workshop','Hall'],
  choices:{shortLength:[2.4,3.4],signDistance:2.6,markedX:2.2,markedZ:-1.4},
  loadout:{health:100,ammo:Infinity},
  resources:{scavengeMs:8000,scavengeCoverReach:2,scavengeMovementTolerance:.015,levelTwoAmmoCrateRounds:6,ammoCrateRounds:4,nodeHoldMs:2000,nodeReach:1.8},
  rewards:{medkitHealth:30},
  directions:[{x:1,z:0},{x:-1,z:0},{x:0,z:-1},{x:0,z:1}],
  spacing:[15,18],startRoomOffset:[-.8,.8],deadEndLength:[4,6],wallThickness:.4,boxesPerRoom:2,
  start:{x:0,z:2.9},exit:{z:2.9,r:1},nodeSize:1.4,playerRadius:.36,
  // Loot ids are the base (meta) item ids. Weighted per level so every base repair part drops:
  // early parts on level 1, mid parts on level 2, rare parts deeper. salvage_crate/data_core turn into
  // Salvage/Data Cores in the base (item-sourced currency). See docs/meta-core-integration.md §8.
  // v1.64: fixed Scrap per cleared level (L1, L2, L3), paid on extract only; mirrors DATA.progression.extractScrapBonus.
  extractScrapBonus:[5,10,15],
  loot:{capacity:4,maxCapacity:10,counts:[2,6,3],
    types:['scrap_alloy','power_cell','cable','fuse','medkit','polymer_plate','servo','optical_sensor','circuit_board','salvage_crate','data_core','hydraulic_component','memory_module','transmitter','power_relay','ai_fragment','bio_sample','scout_rig','dampener_cloak','smg_vector','rifle_marksman','shotgun_breach','encrypted_drive','rebirth_shard','neural_core','archipelago_chart','town_survey','contract_chip','tidal_coil','frost_glass','core_ash'],
    weights:[
      {cable:4,scrap_alloy:4,polymer_plate:3,salvage_crate:4},
      {fuse:3,scrap_alloy:2,power_cell:2,polymer_plate:3,servo:3,optical_sensor:2,circuit_board:2,salvage_crate:4,data_core:2,cable:1,scout_rig:1,smg_vector:1,shotgun_breach:1,power_relay:2,ai_fragment:2.5},
      {salvage_crate:4,data_core:3,circuit_board:2,hydraulic_component:2,memory_module:2,optical_sensor:1,power_relay:3,ai_fragment:3.5,servo:1,polymer_plate:1,bio_sample:1,scout_rig:1,dampener_cloak:1,rifle_marksman:1,shotgun_breach:1,encrypted_drive:1,rebirth_shard:1,neural_core:1,contract_chip:.5,core_ash:.4}],
    pickupRadius:1.6},
  // Level variety (seeded from `${seed}:variety`, so base layouts are unchanged). Level 1 stays gentle: grunts only, no hazards.
  enemyTypes:{
    grunt:{speedMul:1,rangeMul:1,cooldownMul:1,standoff:3.5,color:'#a67072'},
    rusher:{speedMul:1.6,rangeMul:.6,cooldownMul:.8,standoff:1.2,color:'#e0904a'},
    sentry:{speedMul:0,rangeMul:1.35,cooldownMul:1.3,standoff:0,color:'#5d8fd6'},
    thrower:{speedMul:.9,rangeMul:.85,cooldownMul:1,standoff:5,color:'#d8664f'}},
  variety:[
    {mix:{grunt:1},hazards:0,shieldedNodes:0,theme:{floor:'#444f59',trim:'#6c7882'}},
    {mix:{grunt:.55,sentry:.3,thrower:.15},hazards:1,hazardDps:8,shieldedNodes:0,theme:{floor:'#4b4a3f',trim:'#8a8566'}},
    {mix:{grunt:.35,rusher:.3,sentry:.2,thrower:.15},hazards:2,hazardDps:12,shieldedNodes:1,theme:{floor:'#3f3f52',trim:'#7c6fa8'}}],
  // Player stats. Meta computes them (skills + gear, data/progression.js) and passes ?stats=; core clamps again.
  // Without launch params (standalone) the new-player base applies: slower than the old 4.5 m/s (3.9, raised from 3.6 on 12 Dec 2026).
  playerStats:{base:{speed:3.9,stealth:0,maxHealth:100,dashCooldownMs:2500,searchMult:1,shield:0},
    clamp:{speed:[2.5,6],stealth:[0,.6],maxHealth:[50,200],dashCooldownMs:[1500,6000],searchMult:[.6,1],shield:[0,100]},
    gear:['scavenger_vest','scout_rig','dampener_cloak','smg_vector','rifle_marksman','shotgun_breach']},
  // Weapon launch params (?w=) are clamped to these ranges; missing keys fall back to RULES.weapon (Basic).
  weaponIds:['basic_carbine','smg_vector','rifle_marksman','shotgun_breach'],
  weaponClamp:{damage:[1,4],capacity:[1,12],reloadMs:[250,1600],shotIntervalMs:[80,1000],range:[3,12],coneHalfAngleDegrees:[3,25],assistAngleDegrees:[4,30],spreadDegrees:[0,12],knockback:[0,2],pellets:[1,9],homingDegreesPerSecond:[0,240]},
  kitMax:{medkit:2},
  // v2.0 weapon backpack (docs/design-playtest-oct25.md §c): small fixed capacity, separate from the bag's
  // material slots and not affected by armor's bagSlots stat. Full capacity -> explicit swap-or-leave choice.
  backpack:{capacity:2},
  // Toolkit (?tool=id:n). ids/charges must match data/items.js (tool_*); a test cross-checks them.
  // throwRange: auto-aim radius and max arc distance; forward: where a tap lands with no target in range.
  tools:{throwRange:6,forward:4,lureStopDistance:.8,dragPx:90,
    defs:{
      tool_grenade:{kind:'grenade',label:'Grenade',charges:2,fuseMs:1000,radius:2,damage:3},
      tool_emp:{kind:'emp',label:'EMP',charges:1,radius:3,stunMs:4000,stunTypes:['sentry','turret']},
      tool_decoy:{kind:'decoy',label:'Decoy',charges:2,radius:6,lureMs:5000}}},
  junction:globalThis.DATA.raidJunction,
  coop:globalThis.DATA.raidCoop,
  shelf:globalThis.DATA.raidShelf,
  hazard:{size:1.8,onMs:1500,offMs:2500,warnMs:1200,damagePerSecond:12,clearance:2.2},
  // v2.28.48 fuel drums (docs/bit-narrator.md, docs/bug-lint.md `fuel-drums-chain-and-cap`): shared cap for
  // this and future room interactives (live pads, shelves...), so no later toy needs its own room-density rule.
  interactives:{maxPerRoom:2},
  // One shape for every fuel drum: the hand-authored FTUE barrel (nodspel/ftue.js, player-safe) and the
  // seeded ones placed in ordinary Bunker raids (placeFuelDrums below) both come from makeDrum(). A shot
  // (or hitsToDetonate shots) or a nearby blast -- another drum's or an enemy grenadier's -- detonates it: a
  // big readable ring that damages/knocks back enemies, and (outside the FTUE) the player too, tuned as a
  // scare, not a one-hit kill at full HP. Any other idle drum within chainRadius starts a short telegraphed
  // cook-off (flashing band) and detonates chainDelayMs later, which can chain again.
  drum:{r:.62,hitsToDetonate:1,blastRadius:2.5,damage:5,knockback:1.5,playerDamage:18,playerKnockback:1.4,chainRadius:3,chainDelayMs:320,introRange:6},
  // v2.6.0 combat feel (docs/design-combat-feel-oct28.md §2.1/2.2/2.4.1): kill confirmation, hitstop and dodge i-frames.
  feedback:{hitFlashMs:240,damageNumberMs:700,meshFlashMs:80,deathAnimMs:350,killMarkerMs:300,muzzleFlashMs:50,muzzleOffset:.88,recoilMs:60,recoilDistance:.08,firePulseMs:120,hapticShotMs:12,hapticKillMs:25,roomClearMs:1000,
    burst:{particles:12,size:.08,speed:2.5,lifeSeconds:.5,lift:1.8,gravity:6},cameraShake:{hit:{distance:.09,ms:110},kill:{distance:.22,ms:200},playerDamage:{distance:.26,ms:240}}},
  // Perk picker waits killDelayMs after the last kill in the room, and safePick() must stay true for calmMs straight
  // before the picker opens (the raid timer keeps running during this wait; see perks.js pickReady()).
  perkPick:{killDelayMs:1000,calmMs:600},
  // Hitstop: a brief freeze of the paused game clock (perks.js hitstop()), not a second clock. Kill confirmation.
  hitstop:{hitMs:45,killMs:100,lastKillMs:150},
  dash:{distance:4.8,durationSeconds:.22,cooldownMs:2500,iframeMs:150},
  bit:{healPerSecond:5,followDistance:1.6,followSpeed:7,radius:.18,
    // M40 expressive-companion tuning (docs/art-direction.md "M40"): threatRange/extractRange are the
    // detection radii fed into bit-expression.js; hotAggroCount is the "intense firefight" threshold
    // that makes loot/extract flourishes yield to combat readability (see combatIsHot()).
    threatRange:9,extractRange:4,hotAggroCount:2,
    // M42 (docs/design-decisions.md "M42" Q4): Robert rejected grow/recoil/hop/scale -- reactions are
    // face-only now (eye/mouth recipes authored in bit-expression.js). Only screen brightness stays tunable
    // here; hover is always the single pre-M40 bob (see game.mjs frameInner).
    expression:{
      durationMs:{threat:900,damage:650,loot:1100,extract:1300,failure:2500},
      cooldownMs:{threat:2000,damage:350,loot:2800,extract:4000,failure:60000},
      presentation:{
        idle:   {brightness:.5},
        threat: {brightness:.95},
        damage: {brightness:1},
        loot:   {brightness:1},
        extract:{brightness:.95},
        failure:{brightness:.08},
      },
    },
    // M42 (docs/design-decisions.md "M42" Q1-Q3): BIT distract playtest tuning. playtestUnlocked is a
    // temporary bypass of the BIT Bay L1 grind for the 10-11 November 2026 playtest; `?bayL1=0` forces it
    // off so the real unlock gate can still be exercised. zapDamage is applied only if the target survives
    // it (never-lethal), see chipNeverLethal() in bit-distract.js.
    distract:{
      playtestUnlocked:true,
      durationMs:2500,resistantDurationMs:1200,
      cooldownMs:18000,noTargetCooldownMs:8000,
      range:14,zapDamage:1,flySpeed:16,hoverDistance:1.2,
      resistantTypes:['turret','shield_turret','sentry'],
      resistantEncounters:['guard','turret','shield_turret'],
    }},
  killReward:{ammo:1,health:12},enemyHealth:3,combat:{detectRange:10,range:7,cooldownMs:1400,damage:22,bulletSpeed:9,graceMs:3000,standoff:3.5},
  aimControls:{deadZonePx:8,responseSeconds:.06,maxTurnRadiansPerSecond:12,stickRadiusPx:48,tapMs:400,zoneFraction:.45},
  weapon:{coneHalfAngleDegrees:8,range:7,damage:1,capacity:6,reloadMs:700,shotIntervalMs:180,bulletSpeed:19,shotRadius:.32,enemyHitboxMargin:globalThis.DATA.raidCombat.enemyHitboxMargin,nearMissRadius:globalThis.DATA.raidCombat.nearMissRadius,assistAngleDegrees:12,assistWidth:1.1,assistStrength:.65,knockback:0,pellets:1,homingDegreesPerSecond:90,homingAngleDegrees:20},
});
// Pure function of (seed, level): which hand-authored layout of the level's pool a raid uses.
// One shape for every fuel drum (FTUE's hand-authored instance and every seeded one below).
export function makeDrum(id,x,z,overrides={}){
  const D=RULES.drum;
  return {id,kind:'barrel',x,z,r:D.r,hitsToDetonate:D.hitsToDetonate,hits:0,
    blastRadius:D.blastRadius,damage:D.damage,knockback:D.knockback,
    playerDamage:D.playerDamage,playerKnockback:D.playerKnockback,
    chainRadius:D.chainRadius,chainDelayMs:D.chainDelayMs,
    playerSafe:false,active:false,cookingAt:null,...overrides};
}
export function layoutFor(seed,number){const pool=RULES.layouts[number-1];return pool[Math.floor(randomFromSeed(`${seed}:layout:${number}`)()*pool.length)];}
export const layoutIdFor=(seed,number)=>layoutFor(seed,number).id;
const round2=v=>Math.round(v*100)/100;
export function totalNodes(){return RULES.levels.reduce((sum,level)=>sum+level.nodes,0);}
export function randomFromSeed(seed){
  let state=2166136261;
  for(const c of String(seed))state=Math.imul(state^c.charCodeAt(0),16777619);
  return ()=>{state+=0x6D2B79F5;let n=Math.imul(state^(state>>>15),1|state);n^=n+Math.imul(n^(n>>>7),61|n);return ((n^(n>>>14))>>>0)/4294967296;};
}
const opposite=d=>({x:-d.x,z:-d.z});
const equal=(a,b)=>a.x===b.x&&a.z===b.z;
export function extractScrapBonus(levelsCleared){const B=RULES.extractScrapBonus,n=Math.max(0,Math.min(B.length,Math.floor(Number(levelsCleared)||0)));return B.slice(0,n).reduce((a,b)=>a+b,0);}
export function pickWeighted(weights,roll){
  const entries=Object.entries(weights),total=entries.reduce((s,[,w])=>s+w,0);
  let r=roll*total;for(const [id,w] of entries){r-=w;if(r<0)return id;}
  return entries.at(-1)[0];
}
// House containers (Town): medicine cabinet = medkit; the crate is the guaranteed Core-upgrade path
// (level 3: always a power relay, level 2: 40 %), the rest roll from the level table.
export const HOUSE_LOOT={crateRelay:[0,.4,1]};
export function houseItem(kind,number,roll,area='town'){if(kind==='medicine_cabinet')return 'medkit';
  if(kind==='loot_crate'&&roll<HOUSE_LOOT.crateRelay[number-1])return 'power_relay';
  return pickWeighted(areaTable(area,number,'house'),kind==='loot_crate'?(roll-HOUSE_LOOT.crateRelay[number-1])/(1-HOUSE_LOOT.crateRelay[number-1]||1):roll);}
// v1.75 area materials: extra weights merged into the level table (index = level - 1). `world` = floor loot boxes,
// `house` = Town house containers. Frost Glass is house-only; Core Ash (level table, any area) waits for Hard variants.
export const AREA_LOOT={archipelago:{world:[{},{tidal_coil:5},{tidal_coil:10}]},town:{house:[{},{frost_glass:8},{frost_glass:10}]}};
export function areaTable(area,number,where){return{...RULES.loot.weights[number-1],...AREA_LOOT[area]?.[where]?.[number-1]};}
let QUEST_LOOT=null;
// v2.28.6 (playtest t352u): an already-scouted area's chart/survey no longer drops; the crate keeps its normal loot.
let SCOUTED=new Set();
export function setScouted(list){SCOUTED=new Set(Array.isArray(list)?list:[]);}
export const scoutTarget=item=>globalThis.DATA.items.find(i=>i.id===item)?.scouts;
export function setQuestLoot(q){QUEST_LOOT=q&&RULES.loot.types.includes(q.item)&&Number.isInteger(q.level)?{item:q.item,level:q.level,source:globalThis.DATA.items.find(i=>i.id===q.item)?.raidSource}:null;}
// PRB-162: group the missing recipe materials into existing level-1 caches. Quantities and
// mixed contents use the normal one-unit pickup path, preserving the early-room crate cap.
// Quest/scout/key caches are never replaced; the launch recomputes shortages after each return.
let GUARANTEE_LOOT=null;
export function setGuaranteeLoot(list){
  GUARANTEE_LOOT=Array.isArray(list)?list.filter(n=>n&&RULES.loot.types.includes(n.item)&&Number.isInteger(n.count)&&n.count>0).map(n=>({item:n.item,count:n.count})):null;
}
let AREA='bunker';
export const AREAS=['bunker','archipelago','town'];
// v1.44 area progression (docs/meta-core-integration.md §12). Order Bunker -> Archipelago -> Town.
// hpMul/dmgMul scale enemies (rounded), extraEnemies adds seeded enemies per level, mix overrides the
// enemy-type mix, lootFrom blends the next level's table in (more T2), scout = guaranteed map item that
// unlocks the next area in meta when extracted. Level index = zone (1..3).
export const AREA_RULES={
  bunker:{hpMul:1,dmgMul:1,extraEnemies:[1,2,3],scout:{level:3,item:'archipelago_chart'}},
  // sizeMul 1.25 -> 1.75 (Dec 2026, Robert): larger middle-archipelago islands with room for meadow and forest.
  archipelago:{hpMul:1.25,dmgMul:1.15,extraEnemies:[1,2,4],sizeMul:1.75,lootNext:true,
    mix:[{grunt:.7,rusher:.3},{rusher:.4,sentry:.4,thrower:.2},{grunt:.3,rusher:.3,sentry:.2,thrower:.2}],scout:{level:3,item:'town_survey'}},
  town:{hpMul:1.4,dmgMul:1.25,extraEnemies:[1,3,4]}};
export function setArea(a){AREA=AREAS.includes(a)?a:'bunker';return AREA;}
// Hard variant (RULES.hard): a module flag like the area, set once per raid from ?hard=1.
let HARD=false;
export function setHard(on){HARD=!!on;return HARD;}
export const isHard=()=>HARD;
// Area rules with the Hard multipliers on top (hp / damage multiply, extra enemies add).
export function ruleSet(area,hard){const AR=AREA_RULES[area]??AREA_RULES.bunker;if(!hard)return AR;const H=RULES.hard;
  return {...AR,hpMul:AR.hpMul*H.hpMul,dmgMul:AR.dmgMul*H.dmgMul,extraEnemies:(AR.extraEnemies??[0,0,0]).map((v,i)=>v+H.extraEnemies[i])};}
let BIG_LEVELS=false;
export function setLevelMode(mode){BIG_LEVELS=mode==='big';}
export const isBigLevelMode=()=>BIG_LEVELS;
// PRB-12 PR2 (1 Dec 2026): Depth Raid's Archipelago islands read ~2x today's Node Raid
// archipelago rooms (AREA_RULES.archipelago.sizeMul 1.25, ~15-19m) so each connected island is
// real ground to fight and dress with terrain (granite/pine/bush/military kit), not a courtyard.
// Used only when generateLevel's depthArchipelago flag is set -- generateDepthLevel
// (nodspel/depth-level.js) passes it exclusively for area==='archipelago' depth raids. Node Raid
// archipelago (no depth) and the Bunker both keep the existing AREA_RULES sizeMul path untouched.
// roomsByLevel re-shapes area 1 (normally 1 room) into two connected islands and area 3 (normally
// 3 rooms) into one denser island -- area 2 already reads as "two islands" and is left alone.
export const DEPTH_ARCHIPELAGO_ISLAND=Object.freeze({
  longSideM:[28,36],shortRatioRange:[.70,.92],shortFloorM:22,
  bridgeGapM:[8,14],holmeLengthM:[10,18],extractPierLengthM:[8,13],
  roomsByLevel:{1:2,3:1},
});
function depthIslandSize(rng){
  const [lo,hi]=DEPTH_ARCHIPELAGO_ISLAND.longSideM,long=lo+rng()*(hi-lo);
  const [rlo,rhi]=DEPTH_ARCHIPELAGO_ISLAND.shortRatioRange;
  const short=Math.max(DEPTH_ARCHIPELAGO_ISLAND.shortFloorM,long*(rlo+rng()*(rhi-rlo)));
  const long2=round2(long),short2=round2(short);
  return rng()<.5?{w:long2,d:short2}:{w:short2,d:long2};
}
// opts.rooms overrides the room count (the FTUE strings three rooms on level 1); opts.bare skips the
// seeded encounters and fuel drums so a scripted caller places every actor itself. opts.sizeMul scales
// rooms and spacing on top of the area's own sizeMul, and opts.noCrates drops the corner crates
// (the larger Depth Raid bunker, Graff playtest Dec 2026).
export function generateLevel(number,roundSeed,area=AREA,hard=HARD,big=BIG_LEVELS,layoutOverride=null,depthArchipelago=false,opts={}){
  if(big){const level=generateBigLevel(roundSeed,area);applyGuaranteeLoot(level);return level;}
  depthArchipelago=depthArchipelago&&area==='archipelago';
  const base=RULES.levels[number-1];if(!base)throw new RangeError('Level must be 1, 2 or 3.');
  const AR=ruleSet(area,hard),sm=(AR.sizeMul??1)*(opts.sizeMul??1);
  if(hard)roundSeed=`hard^${roundSeed}`;
  const roomsOverride=depthArchipelago?DEPTH_ARCHIPELAGO_ISLAND.roomsByLevel[number]:(opts.rooms??null);
  const rule=(sm===1&&!roomsOverride)?base:{...base,
    ...(sm!==1?{size:{w:base.size.w.map(v=>v*sm),d:base.size.d.map(v=>v*sm)}}:{}),
    ...(roomsOverride?{rooms:roomsOverride}:{})};
  const spacingR=RULES.spacing.map(v=>v*sm);
  const seed=`${roundSeed}:${number}`,rng=randomFromSeed(seed);
  const suffix=String(roundSeed).match(/-(\d+)$/),choiceRng=randomFromSeed(`${roundSeed}:choices`);
  const shortSide=suffix?(Number(suffix[1])%2?-1:1):(choiceRng()<.5?-1:1);
  const between=(a,b)=>Math.round((a+rng()*(b-a))*100)/100;
  // opts.sizeMul snaps scaled sizes and spacing to a 0.5 m grid so walls and corridor ends stay tidy.
  const half=v=>opts.sizeMul?Math.round(v*2)/2:v;
  const pick=items=>items[Math.floor(rng()*items.length)];
  const rooms=[],floors=[],walls=[],boxes=[],nodes=[],enemies=[],corridors=[],deadEnds=[];
  // v1.73: Level 1 of the bunker opens in the fixed control room; every level draws its layout from a seeded pool.
  const lay=layoutOverride??layoutFor(roundSeed,number),SR=number===1&&area==='bunker'?RULES.startRoom:null,srRng=randomFromSeed(`${roundSeed}:startroom`);
  // v2.1.2: archipelago passage openings read .6 wider than their base rule.passage so the
  // chunky boulder clusters either side have room to sit clear of the walkable gap.
  // Archipelago bridges need room for two circling actors and a sideways shot.
  // Widen the whole authored opening (floor AND its paired walls), not just
  // the displayed plank mesh, so physics/nav agree with what players see.
  const t=RULES.wallThickness,door=area==='archipelago'
    ? Math.max(BRIDGE_MIN_WIDTH,(SR?SR.closet.width:rule.passage)+.6)
    : (SR?SR.closet.width:rule.passage),closets=[];
  for(let i=0;i<rule.rooms;i++){
    const ar=lay.rooms?.[i],sized=depthArchipelago?depthIslandSize(rng):null;
    const room={x:between(...RULES.startRoomOffset),z:between(...RULES.startRoomOffset),
      w:sized?sized.w:half(ar?ar.w*sm:between(...rule.size.w)),
      d:sized?sized.d:half(ar?ar.d*sm:between(...rule.size.d)),
      name:RULES.roomNames[i]??'Annex',doors:[]};
    if(SR&&i===0)Object.assign(room,{x:SR.x,z:SR.z,w:SR.w,d:SR.d,name:SR.name});
    if(i){
      const prev=rooms[i-1];
      const choices=RULES.directions.filter(dir=>!equal(dir,prev.incoming??{x:0,z:1}));
      let dir=number===2?{x:-shortSide,z:0}:lay.dirs?.[i-1]??pick(choices);
      // An extra room beyond the authored layout must not fold back onto an earlier room.
      if(opts.rooms&&number!==2&&!lay.dirs?.[i-1]){
        // Keep the flow heading -z or sideways (Depth links leave the exit room southward) and keep
        // clear of the control room's closet branch.
        // A later area's Depth link arrives at room 0 from the side along its own row, so an extra
        // room may not sit in that row, nor in its column (the straight link comes down from the north).
        const row=d=>number>=3&&spacingR.some(sp=>Math.abs(prev.z+d.z*sp-rooms[0].z)<(rooms[0].d+room.d)/2+2||Math.abs(prev.x+d.x*sp-rooms[0].x)<(rooms[0].w+room.w)/2+2);
        const ok=d=>!equal(d,{x:0,z:1})&&!(i===1&&SR&&equal(d,SR.closet.dir))&&!row(d);
        const clear=d=>ok(d)&&spacingR.every(sp=>rooms.every(o=>Math.abs(prev.x+d.x*sp-o.x)>(o.w+room.w)/2+3||Math.abs(prev.z+d.z*sp-o.z)>(o.d+room.d)/2+3));
        dir=[dir,...choices].find(clear)??[dir,...choices].find(ok)??dir;
      }
      const [glo,ghi]=DEPTH_ARCHIPELAGO_ISLAND.bridgeGapM;
      const spacing=depthArchipelago
        ?(dir.x?prev.w/2+room.w/2:prev.d/2+room.d/2)+glo+rng()*(ghi-glo)
        :half(lay.spacing?.[i-1]!=null?lay.spacing[i-1]*sm:between(...spacingR));
      room.x=prev.x+dir.x*spacing;room.z=prev.z+dir.z*spacing;
      prev.doors.push(dir);room.incoming=opposite(dir);room.doors.push(room.incoming);
      const a={x:prev.x+dir.x*prev.w/2,z:prev.z+dir.z*prev.d/2};
      const b={x:room.x-dir.x*room.w/2,z:room.z-dir.z*room.d/2};
      corridors.push({x:(a.x+b.x)/2,z:(a.z+b.z)/2,w:dir.x?Math.abs(b.x-a.x):door,d:dir.z?Math.abs(b.z-a.z):door,width:door,dir});
    }
    rooms.push(room);floors.push({...room});
  }
  // A branch off room 0 that ends in a wall: the level-3 wrong turn, the level-2 side route and the control room closet.
  const addBranch=(room,dir,length,list)=>{
    room.doors.push(dir);
    const edge={x:room.x+dir.x*room.w/2,z:room.z+dir.z*room.d/2};
    const branch={x:edge.x+dir.x*length/2,z:edge.z+dir.z*length/2,w:dir.x?length:door,d:dir.z?length:door,width:door,length,connections:1,roomIndex:0,dir,end:{x:edge.x+dir.x*(length-.8),z:edge.z+dir.z*(length-.8)}};
    list.push(branch);
    walls.push({x:edge.x+dir.x*(length-t/2),z:edge.z+dir.z*(length-t/2),w:dir.x?t:door,d:dir.z?t:door,h:.9});
    return branch;
  };
  if(rule.deadEnd||number===2){
    const room=rooms[0],free=d=>d.z===0&&!room.doors.some(p=>equal(p,d)),authored=lay.deadEnd&&free(lay.deadEnd.dir)?lay.deadEnd:null;
    const dir=number===2?{x:shortSide,z:0}:authored?authored.dir:pick(RULES.directions.filter(free));
    const [hlo,hhi]=DEPTH_ARCHIPELAGO_ISLAND.holmeLengthM;
    const length=depthArchipelago?hlo+rng()*(hhi-hlo):(authored?.length??between(...(number===2?RULES.choices.shortLength:RULES.deadEndLength)));
    addBranch(room,dir,length,deadEnds);
  }
  if(SR)addBranch(rooms[0],SR.closet.dir,SR.closet.length,closets);
  // PRB-12 PR2: the extract sits on its own short pier spur off the room the raid starts in,
  // opposite the door that leads toward the next (deeper) area when a free side allows it --
  // "back = home, forward = deeper" (Robert). Reuses addBranch (islandPier rendering/collision
  // already applies to any branch when area==='archipelago'), not a new bridge system.
  let extractPier=null;
  if(depthArchipelago){
    const room=rooms[0];
    const used=new Set(room.doors.map(d=>`${d.x},${d.z}`));
    const primary=room.doors[0]??null,opp=primary?opposite(primary):null;
    const freeDirs=RULES.directions.filter(d=>!used.has(`${d.x},${d.z}`));
    const dir=(opp&&freeDirs.some(d=>equal(d,opp)))?opp:freeDirs[0];
    if(dir){
      const [elo,ehi]=DEPTH_ARCHIPELAGO_ISLAND.extractPierLengthM;
      extractPier=addBranch(room,dir,elo+rng()*(ehi-elo),deadEnds);
      extractPier.isExtractPier=true;
    }
  }
  for(const corridor of [...corridors,...deadEnds,...closets]){
    // Overlap the seam slightly: rounded centers and dimensions must never
    // produce a floating-point crack between room and corridor footprints.
    floors.push({...corridor,w:corridor.w+(corridor.dir.x?.08:0),d:corridor.d+(corridor.dir.z?.08:0)});
    // Side walls run exactly room-edge to room-edge, flush with the room's own doorway walls but
    // not overlapping them, which leaves a wallThickness-square gap at each corner (the room wall
    // ends at the edge; the corridor wall starts there but never covers the room-side sliver).
    // Extend the room end(s) by `t` to close it. A corridor joins a room at both ends; a branch
    // (dead end / closet, identified by its `end` field) only at its room end - the far end is
    // already sealed by its own cap wall in addBranch, so padding it further would poke past the cap.
    const islandPier=area==='archipelago';
    // Invisible side walls used to reach the shoreline and catch angled movement.
    // Recess them ONLY at the land entrance(s). The existing narrow logical
    // corridor floor still stops actors from stepping into water.
    const trim=islandPier?BRIDGE_LAND_RAIL_RECESS:0;
    const pad=islandPier?0:(corridor.end?t:2*t);
    const shift=islandPier?(corridor.end?trim/2:0):(corridor.end?-t/2:0);
    const cx=corridor.x+corridor.dir.x*shift,cz=corridor.z+corridor.dir.z*shift;
    const shorten=islandPier?trim*(corridor.end?1:2):0;
    for(const sign of [-1,1])walls.push({x:cx+(corridor.dir.z?sign*(door/2-t/2):0),
      z:cz+(corridor.dir.x?sign*(door/2-t/2):0),
      w:corridor.dir.x?Math.max(.3,corridor.w+pad-shorten):t,
      d:corridor.dir.z?Math.max(.3,corridor.d+pad-shorten):t,h:.85});
  }
  for(let i=0;i<rooms.length;i++){
    const room=rooms[i],{x,z,w,d}=room;
    for(const dir of RULES.directions){
      const isX=dir.x!==0,length=isX?d:w;
      const edge={x:x+dir.x*(w/2-t/2),z:z+dir.z*(d/2-t/2)};
      const opening=room.doors.some(p=>equal(p,dir));
      if(!opening)walls.push({...edge,w:isX?t:w,d:isX?d:t,h:dir.z>0?.65:1.15});
      else {
        const mouth=area==='archipelago'?bridgeMouthWidth(door,length,t):door;
        for(const sign of [-1,1])walls.push({x:edge.x+(isX?0:sign*(length+mouth)/4),
          z:edge.z+(isX?sign*(length+mouth)/4:0),
          w:isX?t:(length-mouth)/2,d:isX?(length-mouth)/2:t,h:.85});
      }
    }
    const side=rng()<.5?1:-1;
    if(rule.partition){
      // The doorway is on one side; the node is behind the solid opposite side.
      const gap=side*(w/2-1.5),gapWidth=1.8+(area==='archipelago'?.6:0),left=-w/2,right=w/2;
      // v2.28.6 (playtest 2026-11-08, corridors): at z-.8 the wall-to-wall partition's end jutted into an east/west
      // doorway mouth (door spans z±door/2), cutting its clear width to ~1.5 m -- players and enemies snagged there.
      // With a side door, nudge it just past the door edge (minimal move: node side/gap unchanged). Town mirrors bunker geometry.
      const sideDoor=area!=='archipelago'&&room.doors.some(p=>p.x!==0);
      const pz=sideDoor?Math.min(-.8,-(door/2+t/2+.02)):-.8;
      room.partition={x:x+gap,z:z+pz};
      for(const [lo,hi] of [[left,gap-gapWidth/2],[gap+gapWidth/2,right]])walls.push({x:x+(lo+hi)/2,z:z+pz,w:hi-lo,d:t,h:1.7});
    }
    if(!rule.nodesBeyondPassage||i===rooms.length-1){
      const count=rule.nodesBeyondPassage?rule.nodes:1;
      const no=number!==2&&lay.nodes?.[i];
      for(let j=0;j<count;j++)nodes.push({id:`node-${nodes.length+1}`,...no?{x:x+no.x,z:z+no.z}:{x:x+(number===1?2.5:rule.nodesBeyondPassage?(j===0?-2.3:2.3):side*2.5),z:z+(number===1?.7:rule.partition?-3.2:between(-1.1,1.1))},r:.8,active:false});
    }
    for(let j=0;j<rule.enemies/rule.rooms;j++){const eo=number!==2&&lay.enemies?.[enemies.length];enemies.push({id:`enemy-${enemies.length+1}`,kind:'enemy',...eo?{x:x+eo.x,z:z+eo.z}:{x:x+(j===0?-1:1)*(number===1?2.8:between(2.8,3.6)),z:z+(number===1?.7:rule.enemySpawnZ??(rule.partition?1.1:between(-4,-2.9)))},r:.48,health:rule.enemyHealth??RULES.enemyHealth,speed:rule.enemySpeed});}
    // Corner bands protect the center cross, every edge doorway, partition
    // approach and node branch. Crates cannot disconnect the walkable graph.
    for(const sign of [-1,1]){const b={x:x+sign*between(2.8,w/2-1.3),z:z+between(Math.max(3.5,d/2-2),d/2-1.3),w:1.1,d:1.1,h:1.1};if(!opts.noCrates)boxes.push(b);}
  }
  if(number===2){
    const room=rooms[1];
    for(let i=0;i<enemies.length;i++){
      const eo=lay.enemies?.[i];
      enemies[i].x=room.x+(eo?eo.x:i%2===0?-3.3:3.3);enemies[i].z=room.z+(eo?eo.z:i<enemies.length/2?-4.1:1.1);enemies[i].active=i>=enemies.length/2;
    }
  }
  const last=rooms.at(-1),exit={x:last.x,z:last.z+RULES.exit.z,r:RULES.exit.r};
  if(number===1){exit.x=last.x;exit.z=last.z-2.9;}
  if(lay.exit){exit.x=last.x+lay.exit.x;exit.z=last.z+lay.exit.z;}
  if(extractPier)Object.assign(exit,{x:extractPier.end.x-extractPier.dir.x*1.4,z:extractPier.end.z-extractPier.dir.z*1.4,isExtractPier:true,dir:{...extractPier.dir}});
  const start=rule.deadEnd?{x:rooms[0].x,z:rooms[0].z+.8}:{...RULES.start};
  const lootRng=randomFromSeed(`${seed}:loot`),lootBoxes=[],crateIdx=Math.floor(srRng()*(SR?.crateSpots.length??1)),locked=SR&&srRng()<SR.lockChance;
  // an authored crate spot must be clear of walls, crates, objectives and other pickups
  const lootBlocked=p=>[...walls,...boxes].some(o=>Math.abs(p.x-o.x)<o.w/2+.6&&Math.abs(p.z-o.z)<o.d/2+.6)||[...nodes,exit,...lootBoxes].some(o=>Math.hypot(p.x-o.x,p.z-o.z)<1.8);
  for(let i=0;i<RULES.loot.counts[number-1];i++){
    const marked=i===0,room=number===2?rooms[i<3?0:1]:rooms[i]??rooms[0];
    let point;
    const lootSpur=deadEnds.find(d=>!d.isExtractPier);
    if(marked&&lootSpur)point={x:lootSpur.end.x-lootSpur.dir.x*(number===2?.2:0),z:lootSpur.end.z-lootSpur.dir.z*(number===2?.2:0)};
    else if(SR&&marked)point={...SR.crateSpots[crateIdx]};
    else if(SR&&i===1)point={x:closets[0].end.x,z:closets[0].end.z};
    else if(marked&&number===1)point={x:room.x+shortSide*RULES.choices.markedX,z:room.z+RULES.choices.markedZ};
    else {
      const ao=lay.loot?.[i],spot=ao&&{x:room.x+ao.x,z:room.z+ao.z};
      if(spot&&!lootBlocked(spot))point=spot;
    }
    if(!point){
      // Nonblocking pickups occupy free seeded floor space, away from objectives
      // and one another. Room assignment spreads level two across both rooms.
      for(let attempt=0;attempt<1000;attempt++){
        point={x:room.x+(lootRng()-.5)*(room.w-2),z:room.z+(lootRng()-.5)*(room.d-2)};
        if([...walls,...boxes].some(o=>Math.abs(point.x-o.x)<o.w/2+.6&&Math.abs(point.z-o.z)<o.d/2+.6))continue;
        if([...nodes,exit,...lootBoxes].some(o=>Math.hypot(point.x-o.x,point.z-o.z)<1.8))continue;
        break;
      }
    }
    const table=AR.lootNext||hard&&RULES.hard.lootShift?{...areaTable(area,number,'world'),...Object.fromEntries(Object.entries(RULES.loot.weights[Math.min(number,2)]).filter(([k])=>k!=='core_ash').map(([k,w])=>[k,(areaTable(area,number,'world')[k]??0)+w]))}:areaTable(area,number,'world');
    if(hard&&RULES.hard.coreAsh[number-1])table.core_ash=(table.core_ash??0)+RULES.hard.coreAsh[number-1];
    const item=number===2&&i===1?'medkit':pickWeighted(table,lootRng());
    lootBoxes.push({id:`loot-${i+1}`,...point,marked,item,collected:false});
  }
  // A locked closet door is optional: nodes and extract stay in the room. The keycard crate lies in the room at a fixed spot.
  const doors=[];
  if(locked){
    const c=closets[0],th=RULES.encounters.door.thickness;
    doors.push({id:'door-1',x:round2(c.x-c.dir.x*c.length/2+c.dir.x*.3),z:c.z,w:th,d:c.width,h:RULES.encounters.door.height,locked:true,key:'key-1'});
    lootBoxes.push({id:'key-1',...SR.key,item:'keycard',key:'key-1',marked:false,revealed:true,collected:false,source:'KEYCARD · OPENS THE LOCKED DOOR'});
  }
  const routeChoices=number===2?[
    {kind:'node',dir:corridors[0].dir,length:spacingR[0],sign:{x:rooms[0].x+corridors[0].dir.x*RULES.choices.signDistance,z:rooms[0].z+1.5}},
    {kind:'loot',dir:deadEnds[0].dir,length:deadEnds[0].length,sign:{x:rooms[0].x+deadEnds[0].dir.x*RULES.choices.signDistance,z:rooms[0].z+1.5}}
  ]:[];
  const level=decorateLevel({number,seed,choiceSide:shortSide,title:rule.title,enemyCooldownMs:rule.enemyCooldownMs,enemyDamage:rule.enemyDamage,enemyWindupMs:rule.enemyWindupMs,firstGraceMs:rule.firstGraceMs,rooms,floors,walls,boxes,lootBoxes,nodes,enemies,corridors,deadEnds,routeChoices,start,exit,layoutId:lay.id,...SR?{startRoom:true,closet:closets[0],...doors.length?{doors}:{}}:{}});
  // Encounters shape the layout BEFORE the town re-skin, so a town side passage gets proper ground tiles.
  if(opts.bare)Object.assign(level,{encounters:[],hazards:[],junctions:[],spawners:[]});
  else applyEncounters(level,area,randomFromSeed(`${seed}:encounters`),hard);
  if(hard)level.hard=true;
  if(area!=='bunker')level.area=area;
  if(area==='town'){townizeLevel(level);level.title=`Town · ${level.title}`;
    // house containers roll from this level's loot table (seeded); the medicine cabinet holds a medkit
    if(level.house){const hr=randomFromSeed(`${seed}:house`);for(const c of level.house.containers)c.item=houseItem(c.kind,number,hr(),area);}}
  if(area==='archipelago'){level.archipelago=true;level.title=`Archipelago · ${level.title}`;clearPassageProps(level);}
  applyAreaRules(level,AR);
  // Area rules add extra bodies after encounters: re-prove every shielded guard still has a walkable flank (bug-lint #1).
  ensureRearClearance(level,randomFromSeed(`${seed}:rear`));
  // Fuel drums (toy 1/3, docs/design-decisions.md): ordinary Bunker raids only -- the FTUE keeps its own
  // single hand-authored instance (applyFtueLevel overwrites level.barrels for its scripted level 1).
  if(area==='bunker'&&!opts.bare)placeFuelDrums(level,randomFromSeed(`${seed}:drums`));
  return level;
}
// Seeded placement, after every enemy (base + extra + area mix) is known: 1-2 drums per room
// (RULES.interactives.maxPerRoom), anchored near that room's own enemies (grunts preferred), clear of
// walls/crates, corridors/doors/the exit, nodes/loot and each other. Deterministic per seed.
function placeFuelDrums(level,rng){
  const D=RULES.drum,cap=RULES.interactives.maxPerRoom;
  const solids=[...level.walls,...level.boxes];
  const corridors=[...level.corridors??[],...(level.deadEnds??[]),...(level.closet?[level.closet]:[]),...(level.doors??[])];
  const keep=[level.start,level.exit,...level.nodes,...level.lootBoxes];
  level.barrels=[];
  for(const room of level.rooms){
    const inRoom=e=>Math.abs(e.x-room.x)<=room.w/2&&Math.abs(e.z-room.z)<=room.d/2;
    // A room already running a precision scripted encounter (guard/turret/swarm/shield/door/
    // grenadier -- burst timing or line-of-sight gated) keeps its own single tuned problem, never a
    // drum stacked on top of it (max 1-2 interactives/room). A patrol is L1's gentle first teacher
    // (just a roaming sight cone) and still gets drums, same as any other room.
    if(level.enemies.some(e=>e.encounter&&e.encounter!=='patrol'&&inRoom(e)))continue;
    // Anchor on grunts/patrols only -- never a rusher/sentry/thrower, whose approach/telegraph is
    // tighter and easier for a stray drum obstacle/target to throw off.
    const roomEnemies=level.enemies.filter(e=>(e.type==='grunt'||e.patrol)&&inRoom(e));
    const grunts=roomEnemies.filter(e=>e.type==='grunt'&&!e.patrol);
    const anchors=grunts.length?grunts:roomEnemies;
    if(!anchors.length)continue;
    const n=Math.min(1+(rng()<.5?1:0),cap);
    const occupied=(level.hazards??[]).filter(inRoom).length+(level.junctions??[]).filter(inRoom).length;
    const slots=Math.max(0,Math.min(n,cap-occupied));
    for(let k=0;k<slots;k++){
      const anchor=anchors[Math.floor(rng()*anchors.length)];
      for(let attempt=0;attempt<200;attempt++){
        const angle=rng()*Math.PI*2,reach=1.4+rng()*1.8;
        const p={x:round2(anchor.x+Math.cos(angle)*reach),z:round2(anchor.z+Math.sin(angle)*reach)};
        if(Math.abs(p.x-room.x)>room.w/2-.8||Math.abs(p.z-room.z)>room.d/2-.8)continue;
        if(solids.some(o=>Math.abs(p.x-o.x)<o.w/2+D.r+.3&&Math.abs(p.z-o.z)<o.d/2+D.r+.3))continue;
        if(corridors.some(o=>Math.abs(p.x-o.x)<o.w/2+D.r+.6&&Math.abs(p.z-o.z)<o.d/2+D.r+.6))continue;
        if(keep.some(o=>Math.hypot(p.x-o.x,p.z-o.z)<2.2))continue;
        if(level.barrels.some(o=>Math.hypot(p.x-o.x,p.z-o.z)<D.r*3))continue;
        level.barrels.push(makeDrum(`drum-${level.barrels.length+1}`,p.x,p.z));
        break;
      }
    }
  }
}

// Area difficulty + scouting item on top of the seeded layout (bunker = identity apart from the scout item).
export function applyAreaRules(level,AR){
  const n=level.number,rng=randomFromSeed(`${level.seed}:area`);
  // Extra bodies first (plain seeded grunts), so the area mix below types them like the base enemies.
  const solids=[...level.walls,...level.boxes],keep=[level.start,level.exit,...level.nodes],G=RULES.enemyTypes.grunt;
  // Tier 0 is the comfortable spot; tiers 1-2 accept tighter gaps when a crowded room has no better one.
  for(let k=0;k<(AR.extraEnemies?.[n-1]??0);k++){const room=level.rooms[(k+1)%level.rooms.length];let placed=false;
    for(let tier=0;tier<3&&!placed;tier++)for(let a=0;a<300&&!placed;a++){const p={x:room.x+(rng()-.5)*(room.w-3),z:room.z+(rng()-.5)*(room.d-3)};
      if(solids.some(o=>Math.abs(p.x-o.x)<o.w/2+.8-tier*.15&&Math.abs(p.z-o.z)<o.d/2+.8-tier*.15))continue;
      if(keep.some(o=>Math.hypot(p.x-o.x,p.z-o.z)<(o===level.start?5.5:4)-tier*1.1)||level.enemies.some(o=>Math.hypot(p.x-o.x,p.z-o.z)<1.5-tier*.2))continue;
      level.enemies.push({id:`enemy-${level.enemies.length+1}`,kind:'enemy',x:Math.round(p.x*100)/100,z:Math.round(p.z*100)/100,r:.48,health:RULES.levels[n-1].enemyHealth??RULES.enemyHealth,speed:RULES.levels[n-1].enemySpeed*G.speedMul,
        type:'grunt',rangeMul:G.rangeMul,cooldownMul:G.cooldownMul,standoff:G.standoff,active:!(n===2&&k%2===1),extra:true});placed=true;}} // L2: every other extra is a reserve that wakes when the node lights
  // Encounter enemies keep the type/stats encounters.js gave them.
  // Areas without their own mix (bunker) only re-type the extras, from the level's variety mix.
  for(const [i,e] of level.enemies.entries())if(!e.encounter&&(AR.mix?i>0:e.extra)){const t=RULES.enemyTypes[pickWeighted(AR.mix?AR.mix[n-1]:RULES.variety[n-1].mix,rng())];
    e.speed=(e.speed??0)/(RULES.enemyTypes[e.type]?.speedMul||1)*(t.speedMul||0);e.type=Object.keys(RULES.enemyTypes).find(k=>RULES.enemyTypes[k]===t);e.rangeMul=t.rangeMul;e.cooldownMul=t.cooldownMul;e.standoff=t.standoff;}
  for(const e of level.enemies)e.health=Math.max(1,Math.round((e.health??RULES.enemyHealth)*AR.hpMul));
  {const dm=AR.dmgMul*(RULES.levels[n-1]?.dmgMul??1);level.enemyDamage=Math.round((level.enemyDamage??RULES.combat.damage)*dm);level.dmgMul=dm;}
  if(AR.scout&&AR.scout.level===n&&level.lootBoxes.length&&!SCOUTED.has(scoutTarget(AR.scout.item))){const b=level.lootBoxes.at(-1);b.item=AR.scout.item;b.scout=true;}
  // v1.87 tracked extract quest (e.g. Fuse Box: 2 Fuse from Bunker L2): its level always holds at least one of the item, so the step
  // takes ~1-2 raids instead of a ~10 % roll. Never replaces the scout item. Off unless the meta launch tracks such a quest.
  if(QUEST_LOOT&&QUEST_LOOT.level===n&&(!QUEST_LOOT.source||QUEST_LOOT.source.area===level.area)){
    const b=level.lootBoxes.find(x=>x.item===QUEST_LOOT.item)||level.lootBoxes.find(x=>!x.scout&&!x.key);
    if(b){b.item=QUEST_LOOT.item;b.quest=true;if(QUEST_LOOT.source){b.source=QUEST_LOOT.source.label;b.revealed=true;b.marked=true;}}
  }
  applyGuaranteeLoot(level);
}
function applyGuaranteeLoot(level){
  // Guaranteed recipe units occupy existing caches, never another physical crate. Prefer
  // ordinary caches; mixed contents allow every shortage even when a quest reserves a cache.
  if(GUARANTEE_LOOT?.length&&level.number===1){
    const caches=level.lootBoxes.filter(b=>!b.scout&&!b.quest&&!b.key&&!b.requiresNode);
    const claimed=new Set();
    for(const [i,need] of GUARANTEE_LOOT.entries()){
      const b=caches[i%caches.length];if(!b)continue;
      // Big Map can inherit a template's metadata. Only claims in this pass append units.
      if(!claimed.has(b)){b.item=need.item;b.quantity=need.count;delete b.contents;}
      else (b.contents??=[]).push(...Array(need.count).fill(need.item));
      claimed.add(b);b.guarantee=true;b.marked=true;b.revealed=true;
    }
  }
}
// Seeded variety on top of the base layout: enemy types, hazards, shielded nodes and a colour theme.
function decorateLevel(level){
  const v=RULES.variety[level.number-1],rng=randomFromSeed(`${level.seed}:variety`);
  level.theme=v.theme;
  // The first enemy of every level stays a grunt: a readable anchor that keeps per-level speed tuning.
  for(const [i,enemy] of level.enemies.entries()){
    const roll=rng(),type=i===0?'grunt':pickWeighted(v.mix,roll),t=RULES.enemyTypes[type];
    enemy.type=type;enemy.speed=(enemy.speed??0)*t.speedMul;enemy.rangeMul=t.rangeMul;enemy.cooldownMul=t.cooldownMul;enemy.standoff=t.standoff;
  }
  // Shielded nodes: seeded pick, they ignore shots and must be charged by standing close (hold).
  const shielded=[...level.nodes];
  for(let k=0;k<v.shieldedNodes&&shielded.length;k++)shielded.splice(Math.floor(rng()*shielded.length),1)[0].shielded=true;
  level.hazards=[];
  const H=RULES.hazard,solids=[...level.walls,...level.boxes],keep=[level.start,level.exit,...level.nodes,...level.lootBoxes];
  // Prefer later rooms; fall back to any room (start stays protected by the clearance check).
  const rooms=[...level.rooms.slice(1),level.rooms[0]];
  for(let h=0;h<v.hazards;h++){
    let placed=false;
    for(let k=0;k<rooms.length&&!placed;k++){const room=rooms[(h+k)%rooms.length];
    for(let attempt=0;attempt<200;attempt++){
      const p={x:round2(room.x+(rng()-.5)*(room.w-H.size-1)),z:round2(room.z+(rng()-.5)*(room.d-H.size-1))};
      if(solids.some(o=>Math.abs(p.x-o.x)<o.w/2+H.size/2+.3&&Math.abs(p.z-o.z)<o.d/2+H.size/2+.3))continue;
      if(keep.some(o=>Math.hypot(p.x-o.x,p.z-o.z)<H.clearance))continue;
      if(level.hazards.some(o=>Math.hypot(p.x-o.x,p.z-o.z)<H.size*2))continue;
      level.hazards.push({id:`hazard-${h+1}`,x:p.x,z:p.z,w:H.size,d:H.size,phaseMs:Math.floor(rng()*(H.onMs+H.offMs)),dps:v.hazardDps??H.damagePerSecond});
      placed=true;break;
    }}
  }
  return level;
}
// Pulsing shock pad: 'off' -> 'warn' (telegraph) -> 'on' (damages).
// Scalar state query for the simulation: no timing record allocated each frame.
export function hazardState(hazard,now){
  if(now<(hazard.overloadUntil??0))return 'overload';
  if(now<(hazard.deadUntil??0))return 'dead';
  if(now<(hazard.forcedUntil??0))return 'on';
  const H=RULES.hazard,cycle=H.onMs+H.offMs,t=((now+(hazard.phaseMs??0))%cycle+cycle)%cycle;
  return t>=H.offMs?'on':t>=H.offMs-H.warnMs?'warn':'off';
}
export function hazardTiming(hazard,now,out={}){
  const H=RULES.hazard,cycle=H.onMs+H.offMs,t=((now+(hazard.phaseMs??0))%cycle+cycle)%cycle;
  out.state=hazardState(hazard,now);out.msLeft=0;out.msToOn=0;
  if(out.state==='dead')out.msToOn=hazard.deadUntil-now;
  else if(out.state==='overload')out.msLeft=hazard.overloadUntil-now;
  else if(out.state==='on')out.msLeft=now<(hazard.forcedUntil??0)?hazard.forcedUntil-now:cycle-t;
  else out.msToOn=H.offMs-t;
  return out;
}

// Day 2 = third raid (two completed raids: FTUE, then chain drums). Retained thereafter.
// A pair consumes TWO shared interactive slots. Reserve its room by removing drums there.
// L1 has a tested, clear patrol segment; placing its midpoint on the pad guarantees a crossing.
export function placePowerPads(level,completedRaids=0,ftue=false){
  level.junctions=[];
  const J=RULES.junction;
  if(ftue||completedRaids<J.unlockRaids||level.number!==1||level.big||(level.area??'bunker')!=='bunker'||RULES.interactives.maxPerRoom<2)return false;
  const solids=[...level.walls,...level.boxes,...(level.doors??[])];
  const keep=[level.start,level.exit,...level.nodes,...level.lootBoxes];
  for(const enemy of level.enemies){
    const points=enemy.patrol?.points;if(!points||points.length<2)continue;
    const a=points[0],b=points[1],len=Math.hypot(b.x-a.x,b.z-a.z);if(len<3)continue;
    const ux=(b.x-a.x)/len,uz=(b.z-a.z)/len;
    const room=level.rooms.find(r=>Math.abs(a.x-r.x)<r.w/2&&Math.abs(a.z-r.z)<r.d/2);
    if(!room)continue;
    const inside=(p,r=.5)=>Math.abs(p.x-room.x)<room.w/2-r&&Math.abs(p.z-room.z)<room.d/2-r;
    const clear=(p,r)=>inside(p,r)&&!solids.some(o=>Math.abs(p.x-o.x)<o.w/2+r&&Math.abs(p.z-o.z)<o.d/2+r)&&!keep.some(o=>Math.hypot(p.x-o.x,p.z-o.z)<(o===level.start||o===level.exit?J.exitClearance:r+J.clearance));
    for(const t of [.5,.45,.55,.4,.6,.35,.65,.3,.7,.25,.75,.2,.8,.15,.85,.1,.9,.05,.95,0,1,-.05,1.05,-.1,1.1])for(const shift of [0,.4,-.4,.7,-.7]){
      const pad={id:'power-pad-1',x:round2(a.x+(b.x-a.x)*t-uz*shift),z:round2(a.z+(b.z-a.z)*t+ux*shift),w:RULES.hazard.size,d:RULES.hazard.size,phaseMs:0,dps:RULES.hazard.damagePerSecond};
      // The patrol body fits closer to walls than a whole pad: inset the pad while
      // keeping the walked segment inside its footprint (at most .6 m translation).
      pad.x=round2(Math.max(room.x-room.w/2+1.2,Math.min(room.x+room.w/2-1.2,pad.x)));
      pad.z=round2(Math.max(room.z-room.d/2+1.2,Math.min(room.z+room.d/2-1.2,pad.z)));
      if(!clear(pad,RULES.hazard.size/2))continue;
      for(const side of [1,-1])for(const along of [0,1,-1])for(const viewSide of [1,-1]){
        const box={id:'junction-1',kind:'junction',x:round2(pad.x-uz*J.cableLength*side+ux*along),z:round2(pad.z+ux*J.cableLength*side+uz*along),r:J.r,padId:pad.id};
        if(!clear(box,J.r))continue;
        // Both points are on the room's unobstructed patrol lane; prove the shooting lane too.
        const vantage={x:box.x+ux*J.shootingDistance*viewSide,z:box.z+uz*J.shootingDistance*viewSide};
        if(!clear(vantage,.4))continue;
        let blocked=false;
        for(let k=0;k<=12;k++){const f=k/12,p={x:vantage.x+(box.x-vantage.x)*f,z:vantage.z+(box.z-vantage.z)*f};
          if(solids.some(o=>Math.abs(p.x-o.x)<o.w/2+.15&&Math.abs(p.z-o.z)<o.d/2+.15)){blocked=true;break;}}
        if(blocked)continue;
        box.vantage=vantage;box.patrolId=enemy.id;pad.junctionId=box.id;
        level.barrels=(level.barrels??[]).filter(d=>!inside(d,0));
        level.hazards.push(pad);level.junctions.push(box);return true;
      }
    }
  }
  return false;
}

// Conservative .2 m flood fill with the actual player radius. Required objectives stay
// approachable from spawn with the final footprint present, including static guards.
export function shelfPathsConnected(level,footprint){
  const walk=walkMap({...level,boxes:[...level.boxes,footprint]});
  return [level.exit,...level.nodes].every(p=>{
    for(let i=0;i<16;i++){
      const a=i*Math.PI/8,q={x:p.x+Math.cos(a)*1.2,z:p.z+Math.sin(a)*1.2};
      if(walk(q))return true;
    }
    return false;
  });
}
export function makeShelf(id,x,z,ry=0){
  const S=RULES.shelf,side=Math.abs(Math.sin(ry))>.5,dx=Math.round(Math.sin(ry)),dz=Math.round(Math.cos(ry));
  const footprint={x:x+dx*S.height/2,z:z+dz*S.height/2,w:side?S.height+S.depth:S.width,d:side?S.width:S.height+S.depth};
  return {id,kind:'shelf',x,z,ry,r:S.width/2,hits:0,shotAt:null,tipAt:null,fallenAt:null,active:false,footprint,
    collider:{x,z,w:side?S.depth:S.width,d:side?S.width:S.depth,movementOnly:true}};
}
// L2's 1.8 m corridor is narrower than a fallen 2 m shelf. Use a room edge lane
// instead: against a wall, close to a guard, with a proven route past the footprint.
export function placeSupplyShelves(level,completedRaids=0,ftue=false){
  level.shelves=[];
  const S=RULES.shelf,cap=RULES.interactives.maxPerRoom;
  if(ftue||completedRaids<S.unlockRaids||level.number!==2||level.big||(level.area??'bunker')!=='bunker')return false;
  const solids=[...level.walls,...level.boxes,...level.doors??[]];
  const keep=[level.start,level.exit,...level.nodes,...level.lootBoxes];
  const rng=randomFromSeed(`${level.seed}:shelves`),offset=rng()*2;
  for(const room of level.rooms){
    const inside=p=>Math.abs(p.x-room.x)<=room.w/2&&Math.abs(p.z-room.z)<=room.d/2;
    const occupied=[...level.hazards??[],...level.junctions??[]].filter(inside).length;
    if(occupied>=cap)continue;
    for(const ry of [0,Math.PI/2,Math.PI,-Math.PI/2])for(let i=0;i<14;i++){
      const along=(i%2?1:-1)*(Math.floor(i/2)*.5+offset),dx=Math.round(Math.sin(ry)),dz=Math.round(Math.cos(ry));
      const x=round2(room.x-dx*(room.w/2-S.wallInset)+dz*along),z=round2(room.z-dz*(room.d/2-S.wallInset)-dx*along);
      const shelf=makeShelf('shelf-1',x,z,ry),f=shelf.footprint;
      if(Math.abs(f.x-room.x)+f.w/2>room.w/2-.15||Math.abs(f.z-room.z)+f.d/2>room.d/2-.15)continue;
      if(solids.some(o=>Math.abs(f.x-o.x)<(f.w+o.w)/2+S.clearance&&Math.abs(f.z-o.z)<(f.d+o.d)/2+S.clearance))continue;
      if(keep.some(o=>Math.abs(f.x-o.x)<f.w/2+S.objectiveClearance&&Math.abs(f.z-o.z)<f.d/2+S.objectiveClearance))continue;
      if([...level.hazards??[],...level.junctions??[]].some(o=>Math.abs(f.x-o.x)<f.w/2+(o.r??o.w/2)+S.clearance&&Math.abs(f.z-o.z)<f.d/2+(o.r??o.d/2)+S.clearance))continue;
      const guard=level.enemies.find(e=>e.health>0&&(!e.encounter||e.patrol)&&e.type==='grunt'&&inside(e)&&Math.hypot(e.x-f.x,e.z-f.z)<=S.guardRange);
      if(!guard||!shelfPathsConnected(level,f))continue;
      shelf.guardId=guard.id;shelf.vantage={x:x+dx*3,z:z+dz*3};
      if(solids.some(o=>Math.abs(shelf.vantage.x-o.x)<o.w/2+.4&&Math.abs(shelf.vantage.z-o.z)<o.d/2+.4))continue;
      // Reuse a nearby ordinary grunt (often L2's reserve) as the shelf patrol.
      // No added enemy: the same body/health now walks across the fall lane, using
      // the established sight-cone/alert teacher. Prove the entire swept route.
      const a={x:f.x+dz*S.patrolHalfSpan,z:f.z-dx*S.patrolHalfSpan},b={x:f.x-dz*S.patrolHalfSpan,z:f.z+dx*S.patrolHalfSpan};
      let routeClear=true;
      for(let k=0;k<=16;k++){
        const q={x:a.x+(b.x-a.x)*k/16,z:a.z+(b.z-a.z)*k/16};
        if(Math.abs(q.x-room.x)>room.w/2-.6||Math.abs(q.z-room.z)>room.d/2-.6||solids.some(o=>Math.abs(q.x-o.x)<o.w/2+.55&&Math.abs(q.z-o.z)<o.d/2+.55)||keep.some(o=>Math.hypot(q.x-o.x,q.z-o.z)<1.3)){routeClear=false;break;}
      }
      if(!routeClear)continue;
      const P=RULES.encounters.patrol;
      Object.assign(guard,{x:a.x,z:a.z,active:true,aggro:false,windupMs:P.windupMs,encounter:'patrol',facing:Math.atan2(b.x-a.x,b.z-a.z),patrol:{points:[a,b],i:1,speed:P.walkSpeed,turn:P.turnRadPerSec}});
      (level.encounters??=[]).push({type:'patrol',enemyId:guard.id,x:f.x,z:f.z,points:[a,b]});
      // A shelf takes one slot; reserve its room rather than stacking new lessons.
      level.barrels=(level.barrels??[]).filter(p=>!inside(p));
      level.shelves.push(shelf);return true;
    }
  }
  return false;
}
