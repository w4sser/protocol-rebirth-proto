// PRB-14 INFILTRATE (?mode=infiltrate): one fixed, hand-authored bunker floor for direction B
// ("tactical exploration"). Pure data + geometry -- no DOM, no three. The level object has the same
// shape as a one-area Depth Raid (nodspel/depth-level.js generateDepthLevel), so depth-raid.js's walk-in
// extraction, HUD and result flow work unchanged; stealth/alarm live in nodspel/stealth.js.
//
// Plan view (x right, z toward the camera). Routes: Dock -> Hall -> Barracks (keycard) -> Hall ->
// QUIET duct or LOUD Control -> Airlock gate -> Hangar extract. Vault (greedy) is off Control.
import {RULES} from './levels.js?v=2.54.0';

export const INFIL_T=RULES.wallThickness; // 0.4
export const INFIL_CLEAR=2.4;              // corridor clear width (= Depth clear width)
export const INFIL_LW=INFIL_CLEAR+2*INFIL_T; // 3.2 corridor slab incl. its side walls
export const INFIL_KEY='infil-gate-key';
export const HIGH=1.15,LOW=.65; // camera-facing (+z) walls stay low, like levels.js

// Rooms: x0..x1, z0..z1. open: openings (centre coordinate along that side, width INFIL_LW).
export const INFIL_ROOMS=[
  {id:'dock',name:'LOADING DOCK',x0:-8,x1:4,z0:-4.5,z1:4.5,open:{n:[-2]}},
  {id:'hall',name:'HALL',x0:-8,x1:8,z0:-19,z1:-9,open:{s:[-2,6],n:[-4],e:[-14]}},
  {id:'barracks',name:'BARRACKS',x0:-9,x1:1,z0:-32,z1:-24,open:{s:[-4]}},
  {id:'control',name:'CONTROL',x0:10,x1:22,z0:-19,z1:-9,open:{w:[-14],n:[18],s:[16]}},
  {id:'vault',name:'VAULT',x0:14,x1:22,z0:-31,z1:-23,open:{s:[18]}},
  {id:'airlock',name:'AIRLOCK',x0:13,x1:21,z0:-6,z1:-1,open:{n:[16],w:[-3],s:[17]}},
  {id:'hangar',name:'HANGAR',x0:11,x1:25,z0:1,z1:11,open:{n:[17]}},
];
// Corridors: floor rect + explicit side walls (each wall: [x0,z0,x1,z1]).
const h=INFIL_LW/2,t=INFIL_T;
export const INFIL_CORRIDORS=[
  {id:'c-dock',x0:-2-h,x1:-2+h,z0:-9,z1:-4.5,walls:[[-2-h,-9,-2-h+t,-4.5],[-2+h-t,-9,-2+h,-4.5]]},
  {id:'c-barracks',x0:-4-h,x1:-4+h,z0:-24,z1:-19,walls:[[-4-h,-24,-4-h+t,-19],[-4+h-t,-24,-4+h,-19]]},
  {id:'c-control',x0:8,x1:10,z0:-14-h,z1:-14+h,walls:[[8,-14-h,10,-14-h+t],[8,-14+h-t,10,-14+h]]},
  {id:'c-vault',x0:18-h,x1:18+h,z0:-23,z1:-19,walls:[[18-h,-23,18-h+t,-19],[18+h-t,-23,18+h,-19]]},
  {id:'c-airlock',x0:16-h,x1:16+h,z0:-9,z1:-6,walls:[[16-h,-9,16-h+t,-6],[16+h-t,-9,16+h,-6]]},
  {id:'c-hangar',x0:17-h,x1:17+h,z0:-1,z1:1,walls:[[17-h,-1,17-h+t,1],[17+h-t,-1,17+h,1]]},
  // Service duct: an L from the Hall's south-east door down and east into the Airlock.
  {id:'duct',name:'SERVICE DUCT',x0:6-h,x1:6+h,z0:-9,z1:-3+h,quiet:true,
    walls:[[6-h,-9,6-h+t,-3+h],[6+h-t,-9,6+h,-3-h],[6-h,-3+h-t,13,-3+h],[6+h-t,-3-h,13,-3-h+t]]},
  {id:'duct-east',x0:6+h,x1:13,z0:-3-h,z1:-3+h,quiet:true,walls:[]},
];

export function box(x0,z0,x1,z1,hgt){return {x:(x0+x1)/2,z:(z0+z1)/2,w:Math.abs(x1-x0),d:Math.abs(z1-z0),h:hgt};}
// Split a straight wall run [a,b] by openings (centres) of width INFIL_LW.
function runs(a,b,opens){
  const cuts=[...opens].sort((p,q)=>p-q).map(c=>[c-h,c+h]),out=[];let s=a;
  for(const [lo,hi] of cuts){if(lo>s+1e-6)out.push([s,lo]);s=Math.max(s,hi);}
  if(b>s+1e-6)out.push([s,b]);return out;
}
export function roomWalls(r){
  const o=r.open??{},w=[];
  for(const [a,b] of runs(r.x0,r.x1,o.n??[]))w.push(box(a,r.z0,b,r.z0+t,HIGH));
  for(const [a,b] of runs(r.x0,r.x1,o.s??[]))w.push(box(a,r.z1-t,b,r.z1,LOW));
  for(const [a,b] of runs(r.z0+t,r.z1-t,o.w??[]))w.push(box(r.x0,a,r.x0+t,b,HIGH));
  for(const [a,b] of runs(r.z0+t,r.z1-t,o.e??[]))w.push(box(r.x1-t,a,r.x1,b,HIGH));
  return w;
}
export const rect=r=>({x:(r.x0+r.x1)/2,z:(r.z0+r.z1)/2,w:r.x1-r.x0,d:r.z1-r.z0});

// Doorway nodes for the objective guide (floor chevrons). Each area lists the doorway nodes on its rim.
export const INFIL_NODES={
  dDock:{x:-2,z:-4.5},dHallS:{x:-2,z:-9},dHallN:{x:-4,z:-19},dHallE:{x:8,z:-14},dDuct:{x:6,z:-9},
  dBarr:{x:-4,z:-24},dCtrlW:{x:10,z:-14},dCtrlN:{x:18,z:-19},dCtrlS:{x:16,z:-9},dVault:{x:18,z:-23},
  dAirN:{x:16,z:-6},ductBend:{x:6,z:-3},dAirW:{x:13,z:-3},gate:{x:17,z:-1},dHangar:{x:17,z:1},
};
export const INFIL_AREAS=[
  {id:'dock',nodes:['dDock']},{id:'c-dock',nodes:['dDock','dHallS']},
  {id:'hall',nodes:['dHallS','dHallN','dHallE','dDuct']},{id:'c-barracks',nodes:['dHallN','dBarr']},
  {id:'barracks',nodes:['dBarr']},{id:'c-control',nodes:['dHallE','dCtrlW']},
  {id:'control',nodes:['dCtrlW','dCtrlN','dCtrlS']},{id:'c-vault',nodes:['dCtrlN','dVault']},{id:'vault',nodes:['dVault']},
  {id:'c-airlock',nodes:['dCtrlS','dAirN']},{id:'duct',nodes:['dDuct','ductBend'],chain:true},{id:'duct-east',nodes:['ductBend','dAirW']},
  {id:'airlock',nodes:['dAirN','dAirW','gate']},{id:'c-hangar',nodes:['gate','dHangar']},{id:'hangar',nodes:['dHangar']},
];

// BIT introduces every system once (bug-lint bit-introduces-systems-first); ids are persisted as seen.
export const INFIL_LINES=Object.freeze({
  // raid-start intro: two short cards (goal, then what the coral cones mean)
  introId:'infil_goal',intro:"Get the keycard from Barracks. The vault is optional and shiny. Then walk out through the hangar. Seen or unseen is your call.",
  conesId:'infil_cones2',cones:"The coral fan is what they see. Stay out of it. The meter fills if you don't.",
  coneId:'infil_cone',cone:"Coral is where they look. Standing in it is a decision. A short one.",
  sealedId:'infil_sealed',warn:'#F2C14E',sealed:"Hangar's sealed. It opens itself. Count, or JACK it to cut ten seconds.",
  reopenedId:'infil_reopened',reopened:"Hangar's open. Walk out.",
  sleeperId:'infil_sleeper',sleeper:"Powered down on its dock. Run near it and it reboots grumpy.",
  radioId:'infil_radio',radio:"It's calling home. You have two and a half seconds to disagree.",
  alarmId:'infil_alarm',alarm:"Well. That was the quiet part. Sixty seconds to the hangar.",
  takedownId:'infil_takedown',takedown:"From behind, they never see it coming. Stand there and let it happen.",
  cameraId:'infil_camera',camera:"Cameras sweep. Let the bar fill and everyone gets a postcard of you.",
  laserId:'infil_laser',laser:"Red line, very loud if touched. The duct ones blink. Count.",
  jackId:'infil_jack',jack:"Tap JACK near a laser, a camera, a lock or a guard. I'll be rude to it for a few seconds.",
  vaultId:'infil_vault2',vault:"Vault door. JACK opens it quietly. Standing still here opens it loudly. Your call.",
  wardenId:'infil_warden2',warden:"The Warden. Shield in front only. Walk around it, or get behind it. Do not bring a speech.",
  cardId:'infil_card',card:"That's the keycard. The gate in the Airlock wants it. Duct is quiet, Control is quick.",
  gateId:'infil_gate',gate:"Needs the keycard. It's in Barracks, next to the sleeping robot.",
  respawnId:'infil_respawn',respawn:"They rebuild the ones you drop. Twenty-five seconds, same route. Efficient. Rude.",
  // toolkit (PRB-14 PR7): one dry line per new system, first time it matters
  kitId:'infil_kit',kit:"Pistol is quiet. MP is not. Tap the gun to swap. Ammo doesn't grow back.",
  mpId:'infil_mp',mp:"That was the MP. Everyone within nine metres heard it. Some of them are annoyed.",
  dryId:'infil_dry',dry:"Out of rounds. You still have a knife and me. Get close, or JACK it.",
  smokeId:'infil_smoke',smoke:"Smoke. Nobody sees through it. Including them. Especially them.",
  huntId:'infil_hunt',hunt:"You touched the vault. The vault noticed. Three hunters, coming for you. Leave.",
});
// Floor signs at the Hall's two exits once the keycard is out (QUIET = duct, LOUD = Control).
export const INFIL_SIGNS=Object.freeze([
  {id:'sign-quiet',text:'QUIET · DUCT',x:4.4,z:-10.9,tone:'quiet'},
  {id:'sign-loud',text:'LOUD · CONTROL',x:5.4,z:-14.2,tone:'loud'},
]);
export const INFIL_START={x:-2,z:2.6};
export const INFIL_EXIT={x:21,z:7.5};
// Protected rooms: the first loot taken here sends a hunt wave (stealth.js stepHuntWave) from the back corner farthest from you.
export const INFIL_PROTECTED=Object.freeze([Object.freeze({id:'vault',name:'VAULT',count:3,spawns:Object.freeze([Object.freeze({x:15.2,z:-29.9}),Object.freeze({x:20.8,z:-29.9})])})]);
export const INFIL_SLEEPER={x:-6.2,z:-29.6};

// Guards: every one is driven by nodspel/stealth.js (route = patrol loop; one point = a post that holds postFacing).
const PATROL=RULES.encounters.patrol;
export function guard(id,room,pts,extra={}){
  const a=pts[0],b=pts[1]??pts[0];
  return {id,kind:'enemy',type:'grunt',encounter:'patrol',x:a.x,z:a.z,r:.48,health:PATROL.health,speed:1,rangeMul:1,cooldownMul:1,standoff:3.5,
    facing:pts.length>1?Math.atan2(b.x-a.x,b.z-a.z):(extra.postFacing??0),windupMs:PATROL.windupMs,aggro:false,active:true,depthArea:1,infilRoom:room,infilGuard:true,
    route:pts.map(p=>({...p})),...extra};
}
export function infiltrateEnemies(){
  return [
    guard('infil-dock',  'dock',   [{x:-6.4,z:-2.4},{x:2,z:-2.4}]),
    guard('infil-hall',  'hall',   [{x:-5.5,z:-16.6},{x:4.5,z:-16.6},{x:4.5,z:-11.4},{x:-5.5,z:-11.4}]),
    guard('infil-sleeper','barracks',[{...INFIL_SLEEPER}],{postFacing:0,infilSleeper:true}),
    guard('infil-monitor','control',[{x:13,z:-17.4}],{postFacing:Math.PI,infilPost:true}),
    guard('infil-ctrl',  'control',[{x:12,z:-11.2},{x:20.4,z:-11.2}]),
    // the Warden: heavy, shield on the FRONT arc only (55 deg each side), 6 HP, longer cone. Avoidable: walk around it, jack it, or take it from behind
    guard('infil-warden','hangar', [{x:13.6,z:3.2},{x:20,z:3.2},{x:20,z:9.4},{x:13.6,z:9.4}],{infilHeavy:true,health:6,coneMul:7/6,frontShield:55}),
  ];
}
const crate=(x,z)=>({x,z,w:1.1,d:1.1,h:1.1});
export const INFIL_COVER=[
  crate(-5.6,1.2),crate(1.6,.2),                    // dock
  crate(-2.6,-13.8),crate(2.8,-13.8),crate(-6.6,-17.6),crate(6.4,-17.4), // hall
  crate(-1.2,-27.2),crate(-7.6,-26),                 // barracks lockers
  crate(14.6,-13.6),crate(18.6,-14.4),crate(20.6,-17.6), // control
  crate(15.6,6.4),crate(18.2,5.8),crate(23.4,4.6),   // hangar
];
let lootId=0;
const loot=(x,z,item,extra={})=>({id:`infil-loot-${++lootId}`,x,z,item,collected:false,revealed:false,depthArea:1,...extra});

const SPEC1={no:1,rooms:INFIL_ROOMS,corridors:INFIL_CORRIDORS,nodes:INFIL_NODES,areas:INFIL_AREAS};
// ---- level registry (PR8): level 1 (K-4) is built here; level 2+ live in their own modules and register themselves.
// `ACTIVE` is the spec of the floor last built: the pure guide helpers below (infilAreaAt, infilGuidePath) read it,
// so one page = one floor. A spec is {no,rooms,corridors,nodes,areas,build(seed),...}.
// (kept on globalThis so a version-suffixed and a bare import of this file -- tests do both -- share one registry)
const REG=(globalThis.__prbInfilReg??={specs:{},active:null}),SPECS=REG.specs;
export function registerInfilLevel(spec){SPECS[spec.no]=spec;}
export const infilLevelNumbers=()=>[1,...Object.keys(SPECS).map(Number).filter(Number.isInteger)].sort((a,b)=>a-b);
export const hasInfilLevel=n=>n===1||!!SPECS[n];
export const activeInfil=()=>REG.active;
export function buildInfiltrateLevel(seed='infiltrate',no=1,style='active'){
  if(no!==1&&SPECS[no]){REG.active=SPECS[no];return REG.active.build(seed,style==='combat'?'combat':'active');}
  REG.active=SPEC1;
  return buildLevelOne(seed);
}
function buildLevelOne(seed){
  lootId=0;
  const rooms=INFIL_ROOMS.map(r=>({...rect(r),id:r.id,name:r.name,doors:[],depthArea:1}));
  const floors=[...INFIL_ROOMS.map(r=>({...rect(r),name:r.name,depthArea:1})),
    ...INFIL_CORRIDORS.map(c=>({...rect(c),name:c.name??'CORRIDOR',depthArea:1}))];
  const walls=[...INFIL_ROOMS.flatMap(roomWalls),...INFIL_CORRIDORS.flatMap(c=>c.walls.map(([a,b,c2,d])=>box(a,b,c2,d,HIGH)))];
  const corridors=INFIL_CORRIDORS.map(c=>({...rect(c),id:c.id,width:INFIL_LW,depthArea:1}));
  // Doors: the keycard gate is always locked; bulkheads start open and seal on the alarm (stealth.js).
  const doors=[
    {id:'infil-gate',x:17,z:-1.2,w:INFIL_LW,d:.3,h:1.6,locked:true,key:INFIL_KEY,infilGate:true},
    {id:'infil-hangar-seal',x:17,z:.95,w:INFIL_LW,d:.3,h:1.6,locked:false,infilHangarSeal:true},
    {id:'infil-bh-dock',x:-2,z:-4.7,w:INFIL_LW,d:.3,h:1.6,locked:false,infilBulkhead:'dock'},
    {id:'infil-bh-barracks',x:-4,z:-23.8,w:INFIL_LW,d:.3,h:1.6,locked:false,infilBulkhead:'barracks'},
    {id:'infil-bh-vault',x:18,z:-22.8,w:INFIL_LW,d:.3,h:1.6,locked:false,infilBulkhead:'vault'},
    // vault door: BIT JACK opens it quietly; holding at it hacks it open loudly (nodspel/infiltrate-gadgets.js)
    {id:'infil-vault-door',x:18,z:-20.6,w:INFIL_LW,d:.3,h:1.6,locked:true,infilVaultDoor:true},
  ];
  const lootBoxes=[
    loot(-6.8,3.2,'ammo_pack'),
    loot(-7,-10.2,'cable'),loot(7,-18.2,'power_cell'),
    loot(INFIL_SLEEPER.x+1.3,INFIL_SLEEPER.z+.2,'keycard',{key:INFIL_KEY,revealed:true,source:'KEYCARD · OPENS THE AIRLOCK GATE',infilCard:true}),
    loot(-.4,-30.6,'memory_module'),
    loot(21,-10.4,'data_core'),loot(11,-18,'medkit'),
    loot(15.4,-29.6,'encrypted_drive',{marked:true,infilVault:true,infilProtected:'vault'}),loot(20.6,-29.6,'power_relay',{infilVault:true,infilProtected:'vault'}),loot(18,-30.2,'rifle_marksman',{infilVault:true,infilProtected:'vault'}),
    loot(24,10,'transmitter'),
  ];
  const exit={...INFIL_EXIT,r:1.45,depthArea:1};
  const rules={number:1,title:'Infiltrate',enemyDamage:12,dmgMul:1,enemyCooldownMs:2000,enemyWindupMs:600,firstGraceMs:0};
  return {
    number:1,seed:String(seed),title:'Infiltrate',theme:{floor:'#444f59',trim:'#6c7882'},depth:true,infiltrate:true,
    enemyDamage:rules.enemyDamage,dmgMul:1,enemyCooldownMs:rules.enemyCooldownMs,enemyWindupMs:rules.enemyWindupMs,firstGraceMs:0,
    rooms,floors,walls,boxes:INFIL_COVER.map(b=>({...b})),lootBoxes,enemies:infiltrateEnemies(),corridors,deadEnds:[],doors,
    hazards:[],barrels:[],encounters:[],routeChoices:[],nodes:[],spawners:[],
    start:{...INFIL_START},exit,depthExits:[{...exit,cacheSpot:{x:exit.x-2,z:exit.z}}],depthStarts:[{...INFIL_START,depthArea:1}],
    depthLinks:[],extracts:[{...exit}],depthAreaRules:[rules],depthTerminals:[],
    infilProtected:INFIL_PROTECTED.map(r=>({...r,spawns:r.spawns.map(p=>({...p}))})),
    infil:{no:1,sleeper:INFIL_SLEEPER,signs:INFIL_SIGNS},
  };
}

// ---- objective guide ----
export function infilAreaAt(p){
  const A=REG.active??SPEC1;
  for(const r of A.rooms)if(p.x>=r.x0&&p.x<=r.x1&&p.z>=r.z0&&p.z<=r.z1)return r.id;
  for(const c of A.corridors)if(p.x>=c.x0&&p.x<=c.x1&&p.z>=c.z0&&p.z<=c.z1)return c.id;
  return null;
}
// Where the gate approach is: inside the Airlock, a few steps from the gate.
export const INFIL_AIRLOCK_POINT={x:16,z:-3.4};
// Current objective, step by step: keycard -> reach the airlock (duct = quiet / Control = loud) -> use the card on the
// gate -> extract. `text` is the always-visible HUD line, `short` the on-map marker label. The vault is an optional
// side goal (`optional`), never required to leave. Without `position` the route step stands in for "reach the airlock".
export function fmtInfilClock(ms){const s=Math.max(0,Math.ceil(ms/1000));return Math.floor(s/60)+':'+String(s%60).padStart(2,'0');}
export function hangarPhase(round,now=round?.gameNow??0){
  const a=round?.stealth?.alarm;
  if(!a||round?.level?.infil?.lockdown===false)return {phase:'open',left:0,text:''};
  if(a.sealed){const left=Math.max(0,(a.reopenAt??now)-now);return {phase:'sealed',left,text:'OPENS IN '+fmtInfilClock(left)};}
  if(a.reopenAt!=null)return {phase:'reopened',left:0,text:'OPEN'};
  const left=Math.max(0,a.lockdownAt-now);return {phase:'sealing',left,text:'SEALS IN '+fmtInfilClock(left)};
}
export function infilObjective(round,position,now=round?.gameNow??0){
  if(round?.level?.infil?.objective)return round.level.infil.objective(round,position,now);
  const gate=round?.level?.doors?.find(d=>d.infilGate);
  const vaultLooted=!!round?.level?.lootBoxes?.some(b=>b.infilVault&&b.marked&&b.collected);
  const vault=vaultLooted||round?.stealth?.alarm?null:{text:'OPTIONAL · VAULT LOOT NORTH OF CONTROL · JACK OR HACK THE DOOR',short:'VAULT'};
  if(gate&&!gate.locked){
    const seal=hangarPhase(round,now),hangarDoor=round?.level?.doors?.find(d=>d.infilHangarSeal);
    if(seal.phase==='sealed')return {id:'extract',step:4,label:'SEALED',short:seal.text,text:'HANGAR SEALED · '+seal.text+' · HIDE OR HOLD',hint:'HIDE OR HOLD',point:hangarDoor??INFIL_EXIT,optional:null};
    if(seal.phase==='sealing')return {id:'extract',step:4,label:'GET OUT',short:seal.text,text:'GET OUT · HANGAR '+seal.text,hint:'GET OUT',point:INFIL_EXIT,optional:null};
    return {id:'extract',step:4,label:'EXTRACT',short:'HANGAR',text:'EXTRACT AT THE HANGAR',hint:'HANGAR',point:INFIL_EXIT,optional:null};
  }
  if(round?.keys?.includes(INFIL_KEY)){
    const here=position?infilAreaAt(position):null;
    if(here==='airlock'||here==='c-hangar')return {id:'gate',step:3,label:'GATE',short:'GATE',text:'USE THE KEYCARD ON THE GATE',hint:'KEYCARD IN HAND',point:INFIL_NODES.gate,optional:vault};
    return {id:'route',step:2,label:'AIRLOCK',short:'AIRLOCK',text:'REACH THE AIRLOCK · DUCT (QUIET) OR CONTROL (LOUD)',hint:'KEYCARD IN HAND',point:INFIL_AIRLOCK_POINT,optional:vault};
  }
  const card=round?.level?.lootBoxes?.find(b=>b.infilCard&&!b.collected);
  return {id:'card',step:1,label:'KEYCARD',short:'KEYCARD',text:'FIND THE KEYCARD · BARRACKS',hint:'BARRACKS',point:card?{x:card.x,z:card.z}:INFIL_SLEEPER,optional:vault};
}
// What a locked door needs, in words: shown on the door label and in the bump toast. Pure; `jack` = BIT can JACK this raid.
export const DOOR_COLORS=Object.freeze({keycard:'#F2C14E',jack:'#3FE0D0',warn:'#F2C14E',sealed:'#E4705F',blue:'#4DA3FF',green:'#5FD38D',red:'#FF5A4D'});
const doorWord=d=>d.infilName?d.infilName[0]+d.infilName.slice(1).toLowerCase():'Vault';
export function doorRequirement(round,door,{jack=true,now}={}){
  const at=now??round?.gameNow??0;
  if(door?.infilHangarSeal){
    const seal=hangarPhase(round,at);
    if(seal.phase==='sealed')return {kind:'sealed',have:false,label:'HANGAR · '+seal.text+(jack?' · JACK -10 s':''),short:seal.text,
      toast:jack?`Hangar is sealed. It opens in ${fmtInfilClock(seal.left)}. Hide or hold. JACK cuts 10 s.`:`Hangar is sealed. It opens in ${fmtInfilClock(seal.left)}. Hide or hold.`};
    if(seal.phase==='sealing')return {kind:'warn',have:true,label:'HANGAR · '+seal.text+' · GET OUT',short:seal.text,
      toast:`Hangar is still open. It seals in ${fmtInfilClock(seal.left)}. Get out.`};
    return null;
  }
  if(!door||!door.locked)return null;
  if(door.infilColor){
    const c=door.infilColor,C=c.toUpperCase(),have=!!round?.keys?.includes(door.key);
    return have?{kind:c,have:true,label:C+' DOOR · CARD READY',short:C+' CARD',toast:`${C[0]+c.slice(1)} card in hand. Walk up to the door.`}
      :{kind:c,have:false,label:C+' DOOR · NEEDS THE '+C+' CARD',short:C+' CARD',toast:`This door needs the ${c} card. Cards lie in the halls: blue near the hub, green in the blue room, red by the exit.`};
  }
  if(door.infilGate){
    const have=!!round?.keys?.includes(door.key);
    return have?{kind:'keycard',have:true,label:'GATE · KEYCARD READY',short:'KEYCARD',toast:'Keycard in hand. Walk up to the gate.'}
      :{kind:'keycard',have:false,label:'GATE · KEYCARD FROM BARRACKS',short:'KEYCARD',toast:'Needs the keycard. It is in Barracks, next to the sleeping robot.'};
  }
  if(door.infilVaultDoor)return jack
    ?{kind:'jack',label:(door.infilName??'VAULT')+' · JACK OR HACK (LOUD)',short:'JACK / HACK',toast:`${doorWord(door)} door. Tap JACK next to it, or stand still 4 s to hack it. Hacking is loud — nearby guards will notice.`}
    :{kind:'jack',label:(door.infilName??'VAULT')+' · HOLD STILL TO HACK (LOUD)',short:'HACK',toast:`${doorWord(door)} door. Stand still next to it for 4 s to hack it. Hacking is loud — nearby guards will notice.`};
  if(door.infilBulkhead)return {kind:'sealed',label:'SEALED BY THE ALARM',short:'SEALED',toast:'That room is sealed by the alarm. You do not need it — go to the hangar.'};
  return {kind:'keycard',label:'LOCKED',short:'LOCKED',toast:'Locked.'};
}
// Shortest doorway path from p to the goal point (Dijkstra over the doorway graph). Returns [p,...,goal].
export function infilGuidePath(p,goal){
  const start=infilAreaAt(p),end=infilAreaAt(goal);
  if(!start||!end)return [p,goal];
  if(start===end)return [p,goal];
  const A=REG.active??SPEC1,N=A.nodes,adj=new Map(),add=(a,b)=>{const d=Math.hypot(N[a].x-N[b].x,N[a].z-N[b].z);(adj.get(a)??adj.set(a,[]).get(a)).push([b,d]);};
  for(const area of A.areas){const n=area.nodes;for(let i=0;i<n.length;i++)for(let j=i+1;j<n.length;j++){add(n[i],n[j]);add(n[j],n[i]);}}
  const nodesOf=id=>A.areas.find(a=>a.id===id)?.nodes??[];
  const dist=new Map(),prev=new Map(),todo=new Set(Object.keys(N));
  for(const n of nodesOf(start))dist.set(n,Math.hypot(N[n].x-p.x,N[n].z-p.z));
  const goals=new Set(nodesOf(end));
  while(todo.size){
    let u=null,best=Infinity;for(const n of todo){const d=dist.get(n)??Infinity;if(d<best){best=d;u=n;}}
    if(u==null)break;todo.delete(u);
    for(const [v,w] of adj.get(u)??[]){const nd=best+w;if(nd<(dist.get(v)??Infinity)){dist.set(v,nd);prev.set(v,u);}}
  }
  let last=null,bestEnd=Infinity;
  for(const g of goals){const d=(dist.get(g)??Infinity)+Math.hypot(N[g].x-goal.x,N[g].z-goal.z);if(d<bestEnd){bestEnd=d;last=g;}}
  if(!last)return [p,goal];
  const chain=[];for(let n=last;n;n=prev.get(n))chain.unshift(N[n]);
  return [p,...chain,goal];
}
// Points every `step` metres along a path, starting `from` metres in, for at most `count` points.
// Chevrons anchored to the world, not to the player (Robert 20 Dec 2026: the guide arrows looked jittery, like bad
// frame rate). Points sit at whole multiples of `step` from the path's END, so as the player walks they stay put on
// the floor and simply fade in/out at the ends, instead of being re-laid every time the path is recomputed.
// Each point carries `m`, its index counted from the end: stable while it exists, for per-chevron animation.
export function samplePathAnchored(path,from=1.2,step=1.5,count=4){
  let total=0;for(let i=1;i<path.length;i++)total+=Math.hypot(path[i].x-path[i-1].x,path[i].z-path[i-1].z);
  const out=[];if(total<from)return out;
  let mMax=Math.floor((total-from)/step);
  for(let m=mMax;m>=1&&out.length<count;m--){
    let target=total-m*step,walked=0;
    for(let i=1;i<path.length;i++){
      const a=path[i-1],b=path[i],len=Math.hypot(b.x-a.x,b.z-a.z);if(len<1e-6)continue;
      if(target<=walked+len){const f=(target-walked)/len;out.push({x:a.x+(b.x-a.x)*f,z:a.z+(b.z-a.z)*f,angle:Math.atan2(b.x-a.x,b.z-a.z),m,along:target});break;}
      walked+=len;
    }
  }
  return out;
}
export function samplePath(path,from=1.2,step=1.5,count=4){
  const out=[];let walked=0,next=from;
  for(let i=1;i<path.length&&out.length<count;i++){
    const a=path[i-1],b=path[i],len=Math.hypot(b.x-a.x,b.z-a.z);if(len<1e-6)continue;
    while(next<=walked+len&&out.length<count){const f=(next-walked)/len;out.push({x:a.x+(b.x-a.x)*f,z:a.z+(b.z-a.z)*f,angle:Math.atan2(b.x-a.x,b.z-a.z)});next+=step;}
    walked+=len;
  }
  return out;
}
