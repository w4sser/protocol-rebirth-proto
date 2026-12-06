// PRB-14 PR8 INFILTRATE level 2 "Pressure Vessel" (?mode=infiltrate&level=2): short, dense, overlapping cones.
// Plan (x right, z toward the camera):
//   START -- JUNCTION ---- CORRIDOR (dense guard line) ---------------- EXIT
//               |             |  north: ARCHIVE (protected, best loot, JACK/HACK door, seals on the alarm)
//             SIDE ROOM -- long quiet bypass (blinking laser) -- joins the corridor's east end, EXIT side only
// The exit is never locked: the alarm sends a hunt wave instead of a lockdown. Downed guards in the junction and
// corridor are rebuilt after 25 s (stealth.js stepRespawn). Pure data + geometry, same shape as level 1.
import {RULES} from './levels.js?v=2.28.101';
import {registerInfilLevel,INFIL_LW,INFIL_T,roomWalls,box,rect,guard,HIGH,INFIL_LINES} from './infiltrate-level.js?v=2.28.101';

const h=INFIL_LW/2,t=INFIL_T;
export const L2_START={x:-8,z:0};
export const L2_EXIT={x:44,z:0};
export const L2_ROOMS=[
  {id:'start',name:'START',x0:-12,x1:-4,z0:-4,z1:4,open:{e:[0]}},
  {id:'knut',name:'JUNCTION',x0:0,x1:12,z0:-8,z1:8,open:{w:[0],e:[0],s:[7]}},
  {id:'korridor',name:'CORRIDOR',x0:14,x1:36,z0:-3.5,z1:3.5,open:{w:[0],e:[0],n:[25],s:[32]}},
  {id:'arkiv',name:'ARCHIVE',x0:20,x1:30,z0:-19,z1:-12,open:{s:[25]}},
  {id:'ut',name:'EXIT',x0:38,x1:46,z0:-4,z1:4,open:{w:[0]}},
  {id:'sidorum',name:'SIDE ROOM',x0:2,x1:12,z0:12,z1:20,open:{n:[7],e:[16]}},
];
const hor=(id,x0,x1,zc,name)=>({id,name,x0,x1,z0:zc-h,z1:zc+h,walls:[[x0,zc-h,x1,zc-h+t],[x0,zc+h-t,x1,zc+h]]});
const ver=(id,xc,z0,z1,name)=>({id,name,x0:xc-h,x1:xc+h,z0,z1,walls:[[xc-h,z0,xc-h+t,z1],[xc+h-t,z0,xc+h,z1]]});
export const L2_CORRIDORS=[
  hor('c-start',-4,0,0),hor('c-knut',12,14,0),hor('c-ut',36,38,0),ver('c-arkiv',25,-12,-3.5),ver('c-side1',7,8,12),
  // bypass: east along the south side, then north into the corridor's south door at x=32
  {id:'c-side2',name:'SERVICE DUCT',quiet:true,x0:12,x1:32+h,z0:16-h,z1:16+h,walls:[[12,16-h,32-h,16-h+t],[12,16+h-t,32+h,16+h],[32+h-t,16-h,32+h,16+h]]},
  {id:'c-side3',name:'SERVICE DUCT',quiet:true,x0:32-h,x1:32+h,z0:3.5,z1:16-h,walls:[[32-h,3.5,32-h+t,16-h],[32+h-t,3.5,32+h,16-h]]},
];
export const L2_NODES={
  dStart:{x:-4,z:0},dKnutW:{x:0,z:0},dKnutE:{x:12,z:0},dKnutS:{x:7,z:8},dSide:{x:7,z:12},dSideE:{x:12,z:16},dBend:{x:32,z:16},
  dKorW:{x:14,z:0},dKorS:{x:32,z:3.5},dMouth:{x:25,z:-3.5},dArk:{x:25,z:-12},dKorE:{x:36,z:0},dUt:{x:38,z:0},
};
export const L2_AREAS=[
  {id:'start',nodes:['dStart']},{id:'c-start',nodes:['dStart','dKnutW']},{id:'knut',nodes:['dKnutW','dKnutE','dKnutS']},
  {id:'c-knut',nodes:['dKnutE','dKorW']},{id:'korridor',nodes:['dKorW','dKorE','dKorS','dMouth']},{id:'c-arkiv',nodes:['dMouth','dArk']},
  {id:'arkiv',nodes:['dArk']},{id:'c-ut',nodes:['dKorE','dUt']},{id:'ut',nodes:['dUt']},{id:'c-side1',nodes:['dKnutS','dSide']},
  {id:'sidorum',nodes:['dSide','dSideE']},{id:'c-side2',nodes:['dSideE','dBend']},{id:'c-side3',nodes:['dBend','dKorS']},
];
export const L2_SPAWNS=Object.freeze([
  {x:-8,z:0,area:'start',name:'THE START'},{x:6,z:-5,area:'knut',name:'THE JUNCTION'},{x:34.5,z:-2,area:'korridor',name:'THE CORRIDOR'},{x:42,z:2.5,area:'ut',name:'THE EXIT'},
]);
export const L2_PROTECTED=Object.freeze([Object.freeze({id:'arkiv',name:'ARCHIVE',count:4,spawns:Object.freeze([Object.freeze({x:6,z:-3.5}),Object.freeze({x:6,z:3.5})])})]);
export const L2_CAMERAS=Object.freeze([
  {id:'cam-junction',name:'JUNCTION CAMERA',x:25,z:3.1,base:Math.PI,phase:0}, // faces north over the archive mouth
]);
export const L2_LASERS=Object.freeze([
  {id:'laser-side',name:'DUCT LASER',a:{x:16,z:14.6},b:{x:16,z:17.4},cycle:true,phase:900},
]);
export const L2_RESPAWN=Object.freeze({ms:25000,warnMs:3000,nearM:8,areas:Object.freeze(['knut','korridor'])});
export const L2_LINES=Object.freeze({
  introId:'infil_goal2',intro:"The archive is north off the corridor. Best loot on the station, so naturally it is watched. Take it, then walk out the east end. Or skip it. I won't judge. Much.",
  huntId:'infil_hunt2',hunt:"The archive noticed. Four hunters, coming from behind. Keep walking east.",
  alarmId:'infil_alarm2',alarm:"Well. That was the quiet part. The exit stays open, which they know too. Walk east.",
});

const L2_COMBAT_LINES=Object.freeze({introId:'infil_goal2c',intro:"Combat style. Doors open, no cones, normal ammo. The archive is north off the corridor, the exit is east. Everyone is awake."});
const PATROL=RULES.encounters.patrol;
function enemies(){
  return [
    guard('p2-knut','knut',[{x:3,z:-5.2},{x:10,z:-5.2},{x:10,z:5.2},{x:3,z:5.2}]),
    guard('p2-kor-a','korridor',[{x:16.8,z:-2.3},{x:16.8,z:2.3}]),
    guard('p2-kor-b','korridor',[{x:20.5,z:2.4},{x:28.5,z:2.4}]),
    guard('p2-kor-c','korridor',[{x:27.6,z:-2.6}],{postFacing:-Math.PI/2,infilPost:true}),
    guard('p2-kor-d','korridor',[{x:31,z:2.4},{x:31,z:-2.4}]),
    guard('p2-kor-e','korridor',[{x:35.2,z:-1.9}],{postFacing:-Math.PI/2,infilPost:true}),
    guard('p2-side','sidorum',[{x:4,z:18.2},{x:10,z:18.2}]),
    guard('p2-duct','c-side2',[{x:23,z:16},{x:29.5,z:16}]),
    guard('p2-warden','ut',[{x:40.4,z:-2.6},{x:40.4,z:2.6}],{infilHeavy:true,health:6,coneMul:7/6,frontShield:55}),
  ];
}
const crate=(x,z)=>({x,z,w:1.1,d:1.1,h:1.1});
const COVER=[crate(-9.6,2.6),crate(1.6,-1.6),crate(5.4,2.2),crate(7.6,-2.4),crate(19,-1.6),crate(22.2,-1.5),crate(29.4,1.4),crate(33.8,-2.4),crate(22.6,-14.6),crate(27.6,-17),crate(43,-2.6),crate(5.8,14.6),crate(10,14.6)];
let lootId=0;
const loot=(x,z,item,extra={})=>({id:`infil2-loot-${++lootId}`,x,z,item,collected:false,revealed:false,depthArea:1,...extra});

// Objective: reach the archive (optional: skip it) -> extract at the east end.
export function objective2(round,position,now=round?.gameNow??0){
  const boxes=round?.level?.lootBoxes?.filter(b=>b.infilProtected==='arkiv')??[];
  const looted=boxes.some(b=>b.collected),door=round?.level?.doors?.find(d=>d.infilVaultDoor);
  const bulk=round?.level?.doors?.find(d=>d.infilBulkhead==='arkiv'),sealed=!!bulk?.locked,exit={...L2_EXIT};
  if(!looted&&!sealed){
    const open=door&&!door.locked;
    return {id:'archive',step:1,total:2,label:'ARCHIVE',short:'ARCHIVE',text:open?'ARCHIVE · TAKE THE LOOT':'ARCHIVE · JACK (QUIET) OR HACK (LOUD) THE DOOR',hint:'BEST LOOT',
      point:open?{x:25,z:-16}:{x:25,z:-9.2},optional:{text:'OR SKIP IT · EXIT AT THE EAST END',short:'EXIT'}};
  }
  const alarm=!!round?.stealth?.alarm;
  return {id:'extract',step:2,total:2,label:'EXTRACT',short:'EXIT',text:alarm||looted?'RUN · EXIT AT THE EAST END':'EXTRACT · EAST END OF THE CORRIDOR',hint:'EAST',point:exit,optional:null};
}

function build(seed='infiltrate',style='active'){
  lootId=0;
  const combat=style==='combat';
  const rooms=L2_ROOMS.map(r=>({...rect(r),id:r.id,name:r.name,doors:[],depthArea:1}));
  const floors=[...L2_ROOMS.map(r=>({...rect(r),name:r.name,depthArea:1})),...L2_CORRIDORS.map(c=>({...rect(c),name:c.name??'CORRIDOR',depthArea:1}))];
  const walls=[...L2_ROOMS.flatMap(roomWalls),...L2_CORRIDORS.flatMap(c=>c.walls.map(([a,b,c2,d])=>box(a,b,c2,d,HIGH)))];
  const corridors=L2_CORRIDORS.map(c=>({...rect(c),id:c.id,width:INFIL_LW,depthArea:1}));
  const doors=[
    // bulkhead seals the archive on the alarm (unless you are inside); the door is JACK (quiet) or hold-hack (loud), like the K-4 vault
    {id:'infil-bh-arkiv',x:25,z:-11.8,w:INFIL_LW,d:.3,h:1.6,locked:false,infilBulkhead:'arkiv'},
    {id:'infil-arkiv-door',x:25,z:-9.4,w:INFIL_LW,d:.3,h:1.6,locked:!combat,infilVaultDoor:true,infilName:'ARCHIVE'},
  ];
  const lootBoxes=[
    loot(-9.4,-2.8,'ammo_pack'),loot(-6.2,2.8,'medkit'),
    loot(10.6,-6.6,'cable'),loot(10.6,6.6,'power_cell'),
    loot(10.8,18.6,'ammo_pack'),loot(3.2,13.2,'memory_module'),
    loot(18.6,2.9,'data_core'),loot(34.4,2.8,'circuit_board'),
    loot(21.8,-17.8,'encrypted_drive',{marked:true,infilVault:true,infilProtected:'arkiv'}),loot(28.2,-17.8,'power_relay',{infilVault:true,infilProtected:'arkiv'}),loot(25,-18.2,'rifle_marksman',{infilVault:true,infilProtected:'arkiv'}),
    loot(44.8,3,'transmitter'),
  ];
  const exit={...L2_EXIT,r:1.45,depthArea:1};
  const rules={number:2,title:'Pressure Vessel',enemyDamage:12,dmgMul:1,enemyCooldownMs:2000,enemyWindupMs:600,firstGraceMs:0};
  return {
    number:2,seed:String(seed),title:'Pressure Vessel',theme:{floor:'#444f59',trim:'#6c7882'},depth:true,infiltrate:true,
    enemyDamage:rules.enemyDamage,dmgMul:1,enemyCooldownMs:rules.enemyCooldownMs,enemyWindupMs:rules.enemyWindupMs,firstGraceMs:0,
    rooms,floors,walls,boxes:COVER.map(b=>({...b})),lootBoxes,enemies:enemies(),corridors,deadEnds:[],doors,
    hazards:[],barrels:[],encounters:[],routeChoices:[],nodes:[],spawners:[],
    start:{...L2_START},exit,depthExits:[{...exit,cacheSpot:{x:exit.x-2,z:exit.z}}],depthStarts:[{...L2_START,depthArea:1}],
    depthLinks:[],extracts:[{...exit}],depthAreaRules:[rules],depthTerminals:[],
    infilProtected:L2_PROTECTED.map(r=>({...r,spawns:r.spawns.map(p=>({...p}))})),
    infil:{no:2,style:combat?'combat':'active',name:'PRESSURE VESSEL',sleeper:null,signs:[],spawns:L2_SPAWNS,cameras:combat?[]:L2_CAMERAS,lasers:combat?[]:L2_LASERS,lockdown:false,extractText:'EXTRACT · EAST END OF THE CORRIDOR',respawn:L2_RESPAWN,objective:objective2,
      lines:{...INFIL_LINES,...L2_LINES,...(combat?L2_COMBAT_LINES:{})}},
  };
}
registerInfilLevel({no:2,rooms:L2_ROOMS,corridors:L2_CORRIDORS,nodes:L2_NODES,areas:L2_AREAS,start:L2_START,exit:L2_EXIT,build});
