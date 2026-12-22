// DEAD AIR (?mode=deadair, Raid Prep after the FTUE): one authored Bunker raid, the vertical slice from
// docs/dead-air.md. Pure data + geometry -- no DOM, no three. It registers as a hand-authored floor in the
// INFILTRATE registry so it reuses that floor's objective line, guide chevrons and walk-in extraction, but it
// is NOT a stealth floor: no cones, no alarm, no special kit. The player brings the normal loadout, enemies
// fight with the ordinary combat AI, and nothing pays a clear bonus (game.mjs / depth-raid.js read `deadAir`).
//
// Plan view (x right, z toward the camera):
//            WORKSHOP (generator)                 RADIO ROOM (recording)
//                 |                                      |
//   APPROACH -- HALL -------------------- RELAY HALL (shield turret, patrols, fuel drums)
//                 |                                      |
//   BARRACKS -- EXIT (extract)                   AMMO STORAGE (keeper)
// DEAD AIR 2: the Barracks and Ammo Storage are optional side rooms (docs/dead-air.md).
import '../data/raid-dead-air.js?v=2.55.0';
import {RULES,makeDrum,randomFromSeed,pickWeighted} from './levels.js?v=2.55.0';
import {registerInfilLevel,INFIL_LW,INFIL_T,roomWalls,box,rect,HIGH} from './infiltrate-level.js?v=2.55.0';

export const DEAD_AIR=globalThis.DATA.raidDeadAir;
export const DEAD_AIR_LEVEL='deadair';
const h=INFIL_LW/2,t=INFIL_T;

export const DA_ROOMS=[
  {id:'approach',name:'APPROACH',x0:-14,x1:-3,z0:-5,z1:5,open:{e:[0]}},
  {id:'hall',name:'HALL',x0:2,x1:13,z0:-6,z1:6,open:{w:[0],n:[7.5],e:[0],s:[7.5]},hero:false},
  {id:'workshop',name:'WORKSHOP',x0:0,x1:15,z0:-22,z1:-11,open:{s:[7.5]},hero:true},
  {id:'exit',name:'EXIT',x0:3,x1:12,z0:9,z1:17,open:{n:[7.5],w:[11]}},
  {id:'relay',name:'RELAY HALL',x0:18,x1:34,z0:-8,z1:8,open:{w:[0],n:[30],s:[26]}},
  {id:'radio',name:'RADIO ROOM',x0:22,x1:38,z0:-25,z1:-12,open:{s:[30]},hero:true},
  {id:'barracks',name:'BARRACKS',x0:-15,x1:-3,z0:7,z1:17,open:{e:[11]}},
  {id:'ammo',name:'AMMO STORAGE',x0:20,x1:32,z0:12,z1:22,open:{n:[26]}},
];
const hor=(id,x0,x1,zc)=>({id,x0,x1,z0:zc-h,z1:zc+h,walls:[[x0,zc-h,x1,zc-h+t],[x0,zc+h-t,x1,zc+h]]});
const ver=(id,xc,z0,z1)=>({id,x0:xc-h,x1:xc+h,z0,z1,walls:[[xc-h,z0,xc-h+t,z1],[xc+h-t,z0,xc+h,z1]]});
export const DA_CORRIDORS=[hor('c-approach',-3,2,0),ver('c-workshop',7.5,-11,-6),ver('c-exit',7.5,6,9),hor('c-relay',13,18,0),ver('c-radio',30,-12,-8),
  hor('c-barracks',-3,3,11),ver('c-ammo',26,8,12)];
export const DA_NODES={
  dApp:{x:-3,z:0},dHallW:{x:2,z:0},dHallN:{x:7.5,z:-6},dWs:{x:7.5,z:-11},dHallS:{x:7.5,z:6},dExit:{x:7.5,z:9},
  dHallE:{x:13,z:0},dRelayW:{x:18,z:0},dRelayN:{x:30,z:-8},dRadio:{x:30,z:-12},
  dExitW:{x:3,z:11},dBarracks:{x:-3,z:11},dRelayS:{x:26,z:8},dAmmo:{x:26,z:12},
};
export const DA_AREAS=[
  {id:'approach',nodes:['dApp']},{id:'c-approach',nodes:['dApp','dHallW']},
  {id:'hall',nodes:['dHallW','dHallN','dHallS','dHallE']},{id:'c-workshop',nodes:['dHallN','dWs']},{id:'workshop',nodes:['dWs']},
  {id:'c-exit',nodes:['dHallS','dExit']},{id:'exit',nodes:['dExit','dExitW']},
  {id:'c-relay',nodes:['dHallE','dRelayW']},{id:'relay',nodes:['dRelayW','dRelayN','dRelayS']},
  {id:'c-barracks',nodes:['dExitW','dBarracks']},{id:'barracks',nodes:['dBarracks']},
  {id:'c-ammo',nodes:['dRelayS','dAmmo']},{id:'ammo',nodes:['dAmmo']},
  {id:'c-radio',nodes:['dRelayN','dRadio']},{id:'radio',nodes:['dRadio']},
];
export const DA_START={x:-10,z:0};
export const DA_EXIT={x:7.5,z:14.2};
// Final stand spawns: just out of sight in the barracks link (west) and the hall corridor (north) of the exit room.
export const DA_STAND_SPAWNS=Object.freeze([{x:-.6,z:11},{x:7.5,z:6.6}]);
export const DA_TURRET_DROP={x:27.6,z:-3}; // just in front of the turret, clear of its cover crates
export const DA_HERO_ROOMS=Object.freeze(DA_ROOMS.filter(r=>r.hero).map(r=>r.id));

// Authored props: each is a solid (collision = what you see) drawn as a painted box in the bunker style
// (nodspel/bunker-surfaces.js heroPropMesh). Faces use the painted props atlas cells: 0 console, 1 locker,
// 2 radio rack, 3 filing cabinet, 4 crate, 6 steel. `front` faces -z by default; ry turns it.
const prop=(kind,x,z,w,d,ht,faces,ry=0)=>({x,z,w,d,h:ht,hero:kind,front:faces[0],side:faces[1]??6,top:faces[2]??6,back:faces[3]??6,ry});
// Front faces the room when the prop stands against the north (far) wall: turn it to +z.
const N=Math.PI;
export const DA_PROPS=Object.freeze([
  // WORKSHOP: workbenches, a lathe, tool cabinets and parts crates. The generator (an enemy) stands at the back.
  prop('workbench',3.4,-20.9,2.6,.9,.92,[6,6,6],N),prop('lathe',7.2,-20.8,1.8,1,1.15,[0,6,6],N),
  prop('tool_cabinet',1.0,-17.4,.6,1.6,1.5,[3,6,6],-Math.PI/2),prop('tool_cabinet',1.0,-15.6,.6,1.4,1.5,[1,6,6],-Math.PI/2),
  prop('workbench',4.6,-15.4,2.4,1,.92,[6,6,6]),prop('parts_crate',13.6,-13.2,1,1,.8,[4,4,4]),prop('parts_crate',12.4,-12.6,.9,.9,.7,[4,4,4]),
  // RADIO ROOM: receiver racks along the far wall, two operator consoles, the recording desk, filing cabinets.
  prop('radio_rack',24.2,-24.3,1.3,.6,1.7,[2,6,6],N),prop('radio_rack',25.6,-24.3,1.3,.6,1.7,[2,6,6],N),
  prop('console',28.4,-24.1,2.2,.9,1.15,[0,6,6],N),prop('console',32.0,-24.1,2.2,.9,1.15,[0,6,6],N),
  prop('radio_rack',34.6,-24.3,1.3,.6,1.7,[2,6,6],N),prop('radio_rack',36.0,-24.3,1.3,.6,1.7,[2,6,6],N),
  prop('recording_desk',30.0,-18.9,2.6,1.1,.86,[0,6,6]),
  prop('filing_cabinet',22.7,-19.6,.6,1.1,1.3,[3,6,6],-Math.PI/2),prop('filing_cabinet',22.7,-18.2,.6,1.1,1.3,[3,6,6],-Math.PI/2),
  prop('radio_rack',37.3,-17.4,.6,1.3,1.7,[2,6,6],Math.PI/2),
  // BARRACKS (DEAD AIR 2): bunk frames along the far wall, lockers on the west wall, foot lockers.
  prop('bunk',-12.6,8.0,2.2,.9,.75,[6,6,6],N),prop('bunk',-9.4,8.0,2.2,.9,.75,[6,6,6],N),prop('bunk',-6.2,8.0,2.2,.9,.75,[6,6,6],N),
  prop('locker',-14.3,12.6,.6,1,1.8,[1,6,6],-Math.PI/2),prop('locker',-14.3,13.7,.6,1,1.8,[1,6,6],-Math.PI/2),prop('locker',-14.3,14.8,.6,1,1.8,[1,6,6],-Math.PI/2),
  prop('foot_locker',-11.2,15.6,1.1,.6,.55,[4,4,4]),
  // AMMO STORAGE (DEAD AIR 2): steel shelving on both side walls and sealed ammunition crates in the middle.
  prop('shelf',20.8,16.0,.7,3,1.6,[4,6,6],-Math.PI/2),prop('shelf',20.8,19.6,.7,2.6,1.6,[4,6,6],-Math.PI/2),
  prop('shelf',31.2,16.0,.7,3,1.6,[4,6,6],Math.PI/2),prop('shelf',31.2,19.6,.7,2.6,1.6,[4,6,6],Math.PI/2),
  prop('ammo_crates',24.4,19.4,1.6,1.1,.9,[4,4,4]),prop('ammo_crates',27.8,17.2,1.6,1.1,.9,[4,4,4]),
]);
const crate=(x,z)=>({x,z,w:1.1,d:1.1,h:1.1});
// Relay Hall cover: two lines to hop along while the turret recovers, one crate near the radio door for the flank.
export const DA_COVER=Object.freeze([
  crate(-6,-3),crate(5,3.6),
  crate(21.8,-3.4),crate(21.8,3.2),crate(25.4,-.6),crate(27.4,3.4),crate(32.4,1.6),crate(32.6,-5.4),
]);
// Fuel drums by the patrol crossing in the Relay Hall: the earned reversal (one shot when both patrols are close).
export const DA_DRUMS=Object.freeze([{id:'da-drum-1',x:23.4,z:6.7},{id:'da-drum-2',x:24.9,z:6.9}]);
// Environmental clues: observations, not loot. BIT notices, never explains.
export const DA_CLUES=Object.freeze([
  {id:'deadair_clue_bench',room:'workshop',x:4.6,z:-14.4,text:'HALF-BUILT RECEIVER · ONE FREQUENCY'},
  {id:'deadair_clue_log',room:'radio',x:33.6,z:-22.6,text:'CARRIER LOG · LAST ENTRY: ANSWERED'},
]);
export const DA_LINES=Object.freeze({
  introId:'deadair_goal',intro:"Something is broadcasting on the old listening band. Not me. There's a recording in the radio room past the relay hall. Bring it home. The workshop is on the way, if you like to prepare.",
  turretId:'deadair_turret',turret:"Shield turret on the radio room door. That blue arc is drawing power from somewhere.",
  generatorId:'deadair_generator',generator:"This generator feeds something next door. Something with a shield.",
  powerCutId:'deadair_power_cut',powerCut:"Shield's dark. The turret just got a lot more honest.",
  tapeId:'deadair_tape',tape:"That's the reel. Still on the spindle. Don't play it here. Take it home.",
  benchId:'deadair_clue_bench',bench:"Someone wanted to hear it better. They didn't finish.",
  logId:'deadair_clue_log',log:"Answered. By what, it doesn't say.",
  overloadId:'deadair_overload',overload:"It's overloading. Those are shells now. Watch the floor.",
  turretDropId:'deadair_turret_drop',turretDrop:"Something rattled loose in that wreck. Worth a look.",
  standId:'deadair_stand',stand:"They heard the signal. Stay in the zone until it locks. Shoot them, don't leave.",
  extractId:'deadair_extract',extract:"Got it. Exit is south of the hall. Or look around. Your bag, your risk.",
  ammoId:'deadair_ammo',ammo:"Ammunition storage. Some of these crates were never opened. Someone left in a hurry, or didn't leave.",
  barracksId:'deadair_barracks',barracks:"Bunks for twelve. Made up, every one of them.",
  barracksWakeId:'deadair_barracks_wake',barracksWake:"That reel came off its spindle and something in the barracks noticed. The racks by the exit aren't empty anymore. They opened a strongbox when they got up. Your call.",
});

// Seeded room loot: one item per crate from the room's weighted pool (data/raid-dead-air.js). Never guaranteed.
let lootId=0;
const loot=(x,z,item,extra={})=>({id:`deadair-loot-${++lootId}`,x,z,item,collected:false,revealed:false,depthArea:1,...extra});
function roomLoot(rng,room,x,z){return loot(x,z,pickWeighted(DEAD_AIR.lootPools[room],rng()),{lootRoom:room});}

export function deadAirObjective(round,position){
  const tape=round?.level?.lootBoxes?.find(b=>b.missionItem&&!b.collected);
  if(tape){
    const ws=round?.level?.enemies?.find(e=>e.deadAirGenerator);
    const prep=ws&&ws.health>0&&!round?.deadAirVisited?.workshop?{text:'WORKSHOP · NORTH OF THE HALL',short:'WORKSHOP'}:null;
    return {id:'tape',step:1,total:2,label:'RECORDING',short:'RECORDING',text:'RECOVER THE RECORDING · RADIO ROOM',hint:'RADIO ROOM',point:{x:tape.x,z:tape.z},optional:prep};
  }
  // The high-risk salvage, once released: an optional line, never the objective.
  const box=round?.level?.lootBoxes?.find(b=>b.lootRoom==='strongbox'&&!b.collected);
  return {id:'extract',step:2,total:2,label:'EXTRACT',short:'EXIT',text:'EXTRACT · EXIT SOUTH OF THE HALL',hint:'EXIT',point:{...DA_EXIT},
    optional:box?{text:'STRONGBOX · BARRACKS · RISK',short:'STRONGBOX'}:null};
}

// The final stand, as plain data for depth-raid.js (no functions: the level is plain state).
function finalStandOf(){
  const F=DEAD_AIR.finalStand;
  return {holdMs:F.holdMs,decayPerSec:F.decayPerSec,finaleMs:F.finaleMs,waves:F.waves.map(w=>({...w})),spawns:DA_STAND_SPAWNS.map(p=>({...p}))};
}
// The stand's rushers: built with the level (hidden, inactive swarm members, not hittable) so their visuals load
// and their shaders warm with everything else; depth-raid.js wakes them wave by wave at the spawns.
function standPool(){
  const F=DEAD_AIR.finalStand,T=RULES.enemyTypes.rusher,speed=F.rusherSpeed;
  const n=F.waves.reduce((a,w)=>a+w.count,0),out=[];
  for(let i=0;i<n;i++){const p=DA_STAND_SPAWNS[i%DA_STAND_SPAWNS.length];
    out.push({id:`deadair-stand-${i}`,kind:'enemy',type:'rusher',x:p.x,z:p.z,r:.45,health:F.health,maxHealth:F.health,speed,
      rangeMul:T.rangeMul,cooldownMul:T.cooldownMul,standoff:T.standoff,graceMs:F.emergeMs,swarm:true,active:false,aggro:false,depthArea:1,deadAirRoom:'exit',deadAirStand:true});}
  return out;
}
function enemies(){
  const P=RULES.encounters.patrol,C=RULES.encounters.shield_turret,T=RULES.enemyTypes;
  const patrol=(id,a,b)=>({id,kind:'enemy',type:'grunt',x:a.x,z:a.z,r:.48,health:DEAD_AIR.patrol.health,speed:1,rangeMul:T.grunt.rangeMul,cooldownMul:T.grunt.cooldownMul,standoff:T.grunt.standoff,
    encounter:'patrol',patrol:{points:[{...a},{...b}],i:1,speed:P.walkSpeed,turn:P.turnRadPerSec},facing:Math.atan2(b.x-a.x,b.z-a.z),windupMs:P.windupMs,aggro:false,active:true,depthArea:1,deadAirRoom:'relay'});
  const turret={id:'deadair-turret',kind:'enemy',type:'sentry',x:29.4,z:-4.4,r:DEAD_AIR.turret.radius,visualScale:DEAD_AIR.turret.visualScale,menace:DEAD_AIR.turret.menace,health:DEAD_AIR.turret.health,maxHealth:DEAD_AIR.turret.health,overload:DEAD_AIR.turret.overload,speed:0,rangeMul:T.sentry.rangeMul,cooldownMul:T.sentry.cooldownMul,standoff:0,
    encounter:'shield_turret',archetype:'shield_turret',frontShield:C.frontHalfAngleDeg,facing:Math.atan2(18-29.4,0+4.4),active:true,depthArea:1,deadAirRoom:'relay',deadAirTurret:true};
  const generator={id:'deadair-generator',kind:'enemy',type:'generator',x:12.4,z:-20.4,r:.48,health:DEAD_AIR.generator.health,speed:0,rangeMul:0,cooldownMul:1,standoff:0,
    encounter:'shield',active:true,depthArea:1,deadAirRoom:'workshop',deadAirGenerator:true,powers:[turret.id]};
  // The ammunition storage keeper paces between the shelves (DEAD AIR 2).
  const keeper={...patrol('deadair-keeper',{x:23,z:14.6},{x:29,z:14.6}),health:DEAD_AIR.storageGuard.health,deadAirRoom:'ammo'};
  // Barracks sleepers (DEAD AIR 2, high-risk salvage): dormant on their racks until the recording leaves its
  // spindle (dead-air.js wakes them). Then they pace the barracks; the corridor to the exit stays clear.
  const B=DEAD_AIR.barracks,lanes=[[{x:-12.8,z:11},{x:-6.4,z:11}],[{x:-6.4,z:13.8},{x:-12.8,z:13.8}]];
  const sleepers=lanes.slice(0,B.sleepers).map((l,i)=>({...patrol(`deadair-sleeper-${i+1}`,l[0],l[1]),health:B.health,maxHealth:B.health,deadAirRoom:'barracks',deadAirDormant:true}));
  // The hall patrol (data: DEAD_AIR.hallPatrol): crosses the hall north of the cover crate, facing the approach door.
  const hall=(DEAD_AIR.hallPatrol?.count??0)>0?[{...patrol('deadair-hall',{x:10.6,z:-3.2},{x:4.2,z:-3.2}),deadAirRoom:'hall'}]:[];
  return [...hall,turret,generator,patrol('deadair-patrol-a',{x:23.4,z:-5.8},{x:23.4,z:5.1}),patrol('deadair-patrol-b',{x:25.6,z:5.6},{x:31.6,z:5.6}),keeper,...sleepers];
}

function build(seed='deadair'){
  lootId=0;
  const rng=randomFromSeed(`${seed}:deadair-loot`);
  const rooms=DA_ROOMS.map(r=>({...rect(r),id:r.id,name:r.name,doors:[],depthArea:1,hero:!!r.hero}));
  const floors=[...DA_ROOMS.map(r=>({...rect(r),name:r.name,depthArea:1})),...DA_CORRIDORS.map(c=>({...rect(c),name:'CORRIDOR',depthArea:1}))];
  const walls=[...DA_ROOMS.flatMap(roomWalls),...DA_CORRIDORS.flatMap(c=>c.walls.map(([a,b,c2,d])=>box(a,b,c2,d,HIGH)))];
  const corridors=DA_CORRIDORS.map(c=>({...rect(c),id:c.id,width:INFIL_LW,depthArea:1}));
  // Crate spots per room, best (most guarded) first; DEAD_AIR.crates says how many each room fills.
  const spots={approach:[[-4.6,-3.6]],workshop:[[11.6,-13.4],[8.8,-19.6],[3.4,-19.6]],relay:[[32.6,6.4]],
    radio:[[36.2,-22.8],[24.4,-22.8],[24,-13.6]],barracks:[[-6.2,9.4],[-12.6,9.4]],ammo:[[26,21],[22.2,20.8],[29.6,13.6]]};
  const crates=Object.entries(spots).flatMap(([room,list])=>list.slice(0,DEAD_AIR.crates?.[room]??list.length)
    .map(([x,z])=>Object.assign(roomLoot(rng,room,x,z),{marked:true,source:`CACHE · ${DA_ROOMS.find(r=>r.id===room).name}`})));
  const lootBoxes=[
    loot(-12.6,3.4,'ammo_pack'),loot(13.8,-15,'medkit'),
    loot(30,-17.6,DEAD_AIR.missionItem,{missionItem:true,marked:true,revealed:true,source:'RECORDING · BRING IT HOME',lootRoom:'radio'}),
    loot(-13.4,15.6,'medkit'),loot(29.6,20.8,'ammo_pack'),
    ...crates,
  ];
  // Rolled now (seeded), released into lootBoxes only when the barracks wake (dead-air.js).
  const strongboxes=[[-11.2,16.3],[-4.6,15.8]].slice(0,DEAD_AIR.barracks.strongboxes).map(([x,z])=>roomLoot(rng,'strongbox',x,z));
  for(const b of strongboxes)Object.assign(b,{marked:true,revealed:true,source:'STRONGBOX · BARRACKS'});
  // The turret's wreck: rolled now (seeded), dropped where it stood when it goes down (dead-air.js).
  const turretDrop=DEAD_AIR.turret.dropPool?Object.assign(roomLoot(rng,DEAD_AIR.turret.dropPool,DA_TURRET_DROP.x,DA_TURRET_DROP.z),{marked:true,revealed:true,source:'TURRET WRECK'}):null;
  const exit={...DA_EXIT,r:1.45,depthArea:1};
  const rules={number:1,title:'Dead Air',enemyDamage:Math.round(12*DEAD_AIR.damageMul),dmgMul:DEAD_AIR.damageMul,enemyCooldownMs:2000,enemyWindupMs:600,firstGraceMs:0};
  const boxes=[...DA_COVER.map(b=>({...b})),...DA_PROPS.map(p=>({...p}))];
  return {
    number:1,seed:String(seed),title:'Dead Air',area:'bunker',theme:{floor:'#444f59',trim:'#6c7882'},depth:true,infiltrate:true,deadAir:true,authoredProps:true,
    enemyDamage:rules.enemyDamage,dmgMul:rules.dmgMul,enemyCooldownMs:rules.enemyCooldownMs,enemyWindupMs:rules.enemyWindupMs,firstGraceMs:0,
    rooms,floors,walls,boxes,lootBoxes,enemies:[...enemies(),...standPool()],corridors,deadEnds:[],doors:[],
    hazards:[],junctions:[],barrels:DA_DRUMS.map(d=>makeDrum(d.id,d.x,d.z)),encounters:[],routeChoices:[],nodes:[],spawners:[],
    start:{...DA_START},exit,depthExits:[{...exit,cacheSpot:{x:exit.x-2,z:exit.z}}],depthStarts:[{...DA_START,depthArea:1}],
    depthLinks:[],extracts:[{...exit}],depthAreaRules:[rules],depthTerminals:[],infilProtected:[],
    mission:{id:DEAD_AIR.missionId,item:DEAD_AIR.missionItem,clues:DA_CLUES.map(c=>({...c})),heroRooms:[...DA_HERO_ROOMS]},
    deadAirStrongboxes:strongboxes,deadAirTurretDrop:turretDrop,
    finalStand:DEAD_AIR.finalStand?finalStandOf():null,
    infil:{no:DEAD_AIR_LEVEL,style:'combat',name:'DEAD AIR',sleeper:null,signs:[],spawns:[],cameras:[],lasers:[],lockdown:false,
      extractText:'EXTRACT · EXIT SOUTH OF THE HALL',objective:deadAirObjective,lines:DA_LINES},
  };
}
registerInfilLevel({no:DEAD_AIR_LEVEL,rooms:DA_ROOMS,corridors:DA_CORRIDORS,nodes:DA_NODES,areas:DA_AREAS,start:DA_START,exit:DA_EXIT,build});
export const buildDeadAirLevel=seed=>build(seed);
