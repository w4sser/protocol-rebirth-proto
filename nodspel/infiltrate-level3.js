// PRB-14 PR9 INFILTRATE level 3 "Colour Cards" (?mode=infiltrate&level=3): a long east-west spine with colour-card rooms.
//   START -- HUB ==[BLAST DOOR]== HALL B -- HALL C -- ANTEROOM -- (hangar lock) -- HANGAR/EXIT
//              |  north: RED room (kit)      |  south: BLUE room    |  north: GREEN room
// The cards chain forward: BLUE card in the hub -> BLUE room holds the GREEN card -> GREEN room (hunt wave) -> the RED card
// lies by the exit and opens the RED kit room back by the start (the long walk back, then out again). Unopened colour rooms seal
// on the alarm; the hangar locks down like level 1 (60 s, then sealed 30 s). Downed guards on the spine are rebuilt after 25 s.
// ?style=combat: every door open, no cones/cameras/lasers/alarm lock, normal ammo (see build(seed,style)).
import {RULES} from './levels.js?v=2.28.120';
import {registerInfilLevel,INFIL_LW,INFIL_T,roomWalls,box,rect,guard,HIGH,INFIL_LINES,hangarPhase,fmtInfilClock} from './infiltrate-level.js?v=2.28.120';

const h=INFIL_LW/2,t=INFIL_T;
export const L3_START={x:-8,z:0};
export const L3_EXIT={x:82,z:0};
export const L3_KEYS=Object.freeze({blue:'infil-key-blue',green:'infil-key-green',red:'infil-key-red'});
export const L3_ROOMS=[
  {id:'start',name:'START',x0:-12,x1:-4,z0:-4,z1:4,open:{e:[0]}},
  {id:'a',name:'HUB',x0:0,x1:14,z0:-9,z1:9,open:{w:[0],e:[0],n:[7]}},
  {id:'red',name:'RED ROOM',x0:2,x1:12,z0:-21,z1:-14,open:{s:[7]}},
  {id:'b',name:'HALL B',x0:20,x1:38,z0:-5.5,z1:5.5,open:{w:[0],e:[0],s:[28]}},
  {id:'blue',name:'BLUE ROOM',x0:22,x1:34,z0:11,z1:19,open:{n:[28]}},
  {id:'c',name:'HALL C',x0:42,x1:58,z0:-5.5,z1:5.5,open:{w:[0],e:[0],n:[50]}},
  {id:'green',name:'GREEN ROOM',x0:44,x1:56,z0:-19,z1:-11,open:{s:[50]}},
  {id:'d',name:'ANTEROOM',x0:62,x1:74,z0:-5,z1:5,open:{w:[0],e:[0]}},
  {id:'ut',name:'HANGAR',x0:78,x1:86,z0:-4,z1:4,open:{w:[0]}},
];
const hor=(id,x0,x1,zc,name)=>({id,name,x0,x1,z0:zc-h,z1:zc+h,walls:[[x0,zc-h,x1,zc-h+t],[x0,zc+h-t,x1,zc+h]]});
const ver=(id,xc,z0,z1,name)=>({id,name,x0:xc-h,x1:xc+h,z0,z1,walls:[[xc-h,z0,xc-h+t,z1],[xc+h-t,z0,xc+h,z1]]});
export const L3_CORRIDORS=[
  hor('c-start',-4,0,0),ver('c-red',7,-14,-9),hor('c-ab',14,20,0),ver('c-blue',28,5.5,11),hor('c-bc',38,42,0),
  ver('c-green',50,-11,-5.5),hor('c-cd',58,62,0),hor('c-ut',74,78,0),
];
export const L3_NODES={
  dStart:{x:-4,z:0},dAW:{x:0,z:0},dAE:{x:14,z:0},dAN:{x:7,z:-9},dRed:{x:7,z:-14},dBW:{x:20,z:0},dBE:{x:38,z:0},dBS:{x:28,z:5.5},dBlue:{x:28,z:11},
  dCW:{x:42,z:0},dCE:{x:58,z:0},dCN:{x:50,z:-5.5},dGreen:{x:50,z:-11},dDW:{x:62,z:0},dDE:{x:74,z:0},dUt:{x:78,z:0},
};
export const L3_AREAS=[
  {id:'start',nodes:['dStart']},{id:'c-start',nodes:['dStart','dAW']},{id:'a',nodes:['dAW','dAE','dAN']},{id:'c-red',nodes:['dAN','dRed']},{id:'red',nodes:['dRed']},
  {id:'c-ab',nodes:['dAE','dBW']},{id:'b',nodes:['dBW','dBE','dBS']},{id:'c-blue',nodes:['dBS','dBlue']},{id:'blue',nodes:['dBlue']},
  {id:'c-bc',nodes:['dBE','dCW']},{id:'c',nodes:['dCW','dCE','dCN']},{id:'c-green',nodes:['dCN','dGreen']},{id:'green',nodes:['dGreen']},
  {id:'c-cd',nodes:['dCE','dDW']},{id:'d',nodes:['dDW','dDE']},{id:'c-ut',nodes:['dDE','dUt']},{id:'ut',nodes:['dUt']},
];
export const L3_SPAWNS=Object.freeze([
  {x:-8,z:0,area:'start',name:'THE START'},{x:5,z:-5,area:'a',name:'THE HUB'},{x:36,z:-3.6,area:'b',name:'HALL B'},{x:56,z:3,area:'c',name:'HALL C'},{x:72,z:2.6,area:'d',name:'THE ANTEROOM'},
]);
const P=(x,z)=>Object.freeze({x,z});
export const L3_PROTECTED=Object.freeze([
  Object.freeze({id:'green',name:'GREEN ROOM',count:3,spawns:Object.freeze([P(43.6,-2.6),P(43.6,2.6)])}),
  Object.freeze({id:'red',name:'RED ROOM',count:4,spawns:Object.freeze([P(-9,-2.6),P(-9,2.6)])}), // from behind: out of the start room
]);
export const L3_CAMERAS=Object.freeze([
  {id:'cam-b',name:'HALL B CAMERA',x:29,z:-5.1,base:0,phase:0},          // faces south over the hall
  {id:'cam-c',name:'HALL C CAMERA',x:50,z:5.1,base:Math.PI,phase:.35},   // faces north over the green-room mouth side
]);
export const L3_LASERS=Object.freeze([
  {id:'laser-blue',name:'DOOR LASER',a:{x:30.4,z:11.8},b:{x:30.4,z:18.2},cycle:true,phase:0}, // splits the blue room: the green card is behind it
]);
export const L3_RESPAWN=Object.freeze({ms:25000,warnMs:3000,nearM:8,areas:Object.freeze(['a','b','c','d'])});
export const L3_LINES=Object.freeze({
  introId:'infil_goal3',intro:"Long way east. Blue and green rooms are loot. The red card is by the exit and opens the kit room back at the start. Yes, back. The route is the price.",
  cardId:'infil_card3',card:"Colour cards. One door each, then the card is spent. Pockets are small.",
  redId:'infil_red3',red:"Red card. The kit room is back by the start. All the way back. I will walk beside you, judgmentally.",
  vaultId:'infil_blast3',vault:"Blast door. JACK opens it quietly. Standing still opens it loudly. Same offer as always.",
  huntId:'infil_hunt3',hunt:"That room had defenders. Hunters, coming from behind. Keep moving.",
});
const COMBAT_LINES=Object.freeze({introId:'infil_goal3c',intro:"Combat style. Doors open, no cones, normal ammo. Everyone's awake and annoyed. East end, in your own time."});

function enemies(){
  return [
    guard('p3-a1','a',[{x:3,z:-6.5},{x:11,z:-6.5},{x:11,z:6.5},{x:3,z:6.5}]),
    guard('p3-a2','a',[{x:12.6,z:-3.2}],{postFacing:-Math.PI/2,infilPost:true}),
    guard('p3-b1','b',[{x:22.4,z:-4.2},{x:22.4,z:4.2}]),
    guard('p3-b2','b',[{x:26,z:3.8},{x:35,z:3.8}]),
    guard('p3-b3','b',[{x:35.6,z:-3.9}],{postFacing:-Math.PI/2,infilPost:true}),
    guard('p3-b4','b',[{x:31,z:4.2},{x:31,z:-4.2}]),
    guard('p3-blue','blue',[{x:32.6,z:13.6},{x:32.6,z:17.2}]),
    guard('p3-c1','c',[{x:44.4,z:-4.2},{x:44.4,z:4.2}]),
    guard('p3-c2','c',[{x:46,z:-3.8},{x:55,z:-3.8}]),
    guard('p3-c3','c',[{x:55.8,z:3.6}],{postFacing:-Math.PI/2,infilPost:true}),
    guard('p3-green','green',[{x:45.8,z:-15.4},{x:54.2,z:-15.4}]),
    guard('p3-d1','d',[{x:70.4,z:3.8}],{postFacing:-Math.PI/2,infilPost:true}),
    guard('p3-warden','d',[{x:65.6,z:-3},{x:65.6,z:3}],{infilHeavy:true,health:6,coneMul:7/6,frontShield:55}),
    guard('p3-red','red',[{x:4.4,z:-17.6},{x:9.6,z:-17.6}]),
  ];
}
const crate=(x,z)=>({x,z,w:1.1,d:1.1,h:1.1});
const COVER=[
  crate(-9.6,2.6),crate(4.4,2.4),crate(9.4,-2.4),crate(1.8,-3),
  crate(24.4,-1.6),crate(33.6,1.4),crate(34.6,-1.2),crate(25.4,-4.4),
  crate(46.4,1.8),crate(51.6,1.4),crate(54.4,-1.6),
  crate(64.4,2.2),crate(68.8,2.4),crate(71.4,1.4),
  crate(27,16.2),crate(11.2,-17),crate(45.6,-12.4),crate(83.8,-2.4),
];
let lootId=0;
const loot=(x,z,item,extra={})=>({id:`infil3-loot-${++lootId}`,x,z,item,collected:false,revealed:false,depthArea:1,...extra});
const card=(x,z,color,source)=>loot(x,z,'keycard',{key:L3_KEYS[color],revealed:true,source,infilCard:true,infilColor:color});

const has=(round,k)=>!!round?.keys?.includes(k);
const doorOf=(round,id)=>round?.level?.doors?.find(d=>d.id===id);
const lootedRoom=(round,id)=>!!round?.level?.lootBoxes?.some(b=>b.infilProtected===id&&b.collected);
const colorState=(round,c)=>{const door=doorOf(round,`infil-door-${c}`),bh=doorOf(round,`infil-bh-${c}`);return {door,open:!!door&&!door.locked,sealed:!!bh?.locked&&!!door?.locked,looted:lootedRoom(round,c)};};
// Objective: blast door -> exit. Cards are optional detours; the red card turns the primary line into the long walk back.
export function objective3(round,position,now=round?.gameNow??0){
  const exit={...L3_EXIT},combat=round?.level?.infil?.style==='combat';
  const seal=hangarPhase(round,now),hangarDoor=doorOf(round,'infil-hangar-seal');
  if(!combat&&seal.phase==='sealed')return {id:'extract',step:2,total:2,label:'SEALED',short:seal.text,text:'HANGAR SEALED · '+seal.text+' · HIDE OR HOLD',hint:'HIDE OR HOLD',point:hangarDoor??exit,optional:null};
  if(!combat&&seal.phase==='sealing')return {id:'extract',step:2,total:2,label:'GET OUT',short:seal.text,text:'GET OUT · HANGAR '+seal.text,hint:'GET OUT',point:exit,optional:null};
  if(combat)return {id:'extract',step:1,total:1,label:'EXTRACT',short:'EXIT',text:'EXTRACT · FAR EAST END',hint:'EAST',point:exit,
    optional:{text:'OPTIONAL · BLUE, GREEN AND RED ROOMS ARE OPEN',short:'LOOT'}};
  const blast=doorOf(round,'infil-blast');
  if(blast?.locked)return {id:'blast',step:1,total:2,label:'BLAST DOOR',short:'BLAST DOOR',text:'BLAST DOOR · JACK (QUIET) OR HACK (LOUD)',hint:'BLAST DOOR',point:{x:17,z:0},
    optional:has(round,L3_KEYS.blue)?{text:'OPTIONAL · BLUE DOOR · SOUTH OF HALL B',short:'BLUE'}:colorState(round,'blue').open?null:{text:'OPTIONAL · BLUE CARD IN THIS HUB',short:'BLUE CARD'}};
  const red=colorState(round,'red'),blue=colorState(round,'blue'),green=colorState(round,'green');
  if(has(round,L3_KEYS.red)&&!red.open&&!red.sealed)
    return {id:'red',step:2,total:2,label:'RED ROOM',short:'RED ROOM',text:'RED CARD · BACK TO THE KIT ROOM BY THE START',hint:'KIT ROOM',point:{x:7,z:-11.4},optional:{text:'OR EXIT NOW · EAST END',short:'EXIT'}};
  if(red.open&&!red.looted&&!round?.stealth?.alarm)
    return {id:'red',step:2,total:2,label:'RED ROOM',short:'RED ROOM',text:'RED ROOM · TAKE THE KIT',hint:'KIT',point:{x:7,z:-18},optional:{text:'OR EXIT NOW · EAST END',short:'EXIT'}};
  const alarm=!!round?.stealth?.alarm;
  let optional=null;
  if(has(round,L3_KEYS.green)&&!green.open&&!green.sealed)optional={text:'OPTIONAL · GREEN DOOR · NORTH OF HALL C',short:'GREEN'};
  else if(has(round,L3_KEYS.blue)&&!blue.open&&!blue.sealed)optional={text:'OPTIONAL · BLUE DOOR · SOUTH OF HALL B',short:'BLUE'};
  else if(!alarm&&!has(round,L3_KEYS.red)&&!red.open&&!red.sealed&&round?.level?.lootBoxes?.some(b=>b.infilColor==='red'&&!b.collected))optional={text:'OPTIONAL · RED CARD NEAR THE EXIT · OPENS THE KIT ROOM',short:'RED CARD'};
  return {id:'extract',step:2,total:2,label:'EXTRACT',short:'EXIT',text:alarm?'RUN · EXIT AT THE FAR EAST END':'EXTRACT · FAR EAST END',hint:'EAST',point:exit,optional};
}

function build(seed='infiltrate',style='active'){
  lootId=0;
  const combat=style==='combat';
  const rooms=L3_ROOMS.map(r=>({...rect(r),id:r.id,name:r.name,doors:[],depthArea:1}));
  const floors=[...L3_ROOMS.map(r=>({...rect(r),name:r.name,depthArea:1})),...L3_CORRIDORS.map(c=>({...rect(c),name:c.name??'CORRIDOR',depthArea:1}))];
  const walls=[...L3_ROOMS.flatMap(roomWalls),...L3_CORRIDORS.flatMap(c=>c.walls.map(([a,b,c2,d])=>box(a,b,c2,d,HIGH)))];
  const corridors=L3_CORRIDORS.map(c=>({...rect(c),id:c.id,width:INFIL_LW,depthArea:1}));
  const colour=(c,name,x,zBulk,zDoor)=>[
    {id:`infil-bh-${c}`,x,z:zBulk,w:INFIL_LW,d:.3,h:1.6,locked:false,infilBulkhead:c,infilKeyDoor:`infil-door-${c}`},
    {id:`infil-door-${c}`,x,z:zDoor,w:INFIL_LW,d:.3,h:1.6,locked:!combat,key:L3_KEYS[c],infilColor:c,infilName:name},
  ];
  const doors=[
    ...colour('red','RED',7,-13.8,-11.4),...colour('blue','BLUE',28,10.8,8.2),...colour('green','GREEN',50,-10.8,-8.2),
    // the spine's blast door: JACK (quiet) or hold-hack (loud), like the K-4 vault door; it is turned on its side (a wall across the corridor)
    {id:'infil-blast',x:17,z:0,w:.3,d:INFIL_LW,h:1.6,locked:!combat,infilVaultDoor:true,infilName:'BLAST'},
    {id:'infil-hangar-seal',x:76,z:0,w:.3,d:INFIL_LW,h:1.6,locked:false,infilHangarSeal:true},
  ];
  const lootBoxes=[
    loot(-9.4,-2.8,'ammo_pack'),loot(-6.2,2.8,'medkit'),
    loot(1.8,-7.6,'cable'),loot(12.4,7.6,'power_cell'),card(12.8,7.8,'blue','BLUE CARD · OPENS THE BLUE ROOM'),
    loot(24.6,-4.8,'circuit_board'),loot(36.6,4.8,'memory_module'),
    loot(23.4,17.8,'ammo_pack'),loot(23.2,13,'medkit'),card(32.6,17.4,'green','GREEN CARD · OPENS THE GREEN ROOM'),loot(32.6,12.4,'power_cell'),
    loot(43.6,4.8,'fuse'),loot(56.6,-4.6,'data_core'),
    loot(46.4,-18,'encrypted_drive',{marked:true,infilVault:true,infilProtected:'green'}),loot(53.6,-18,'power_relay',{infilVault:true,infilProtected:'green'}),loot(50,-18.4,'medkit',{infilProtected:'green'}),
    loot(63.4,4.6,'data_core'),card(72.6,-4,'red','RED CARD · OPENS THE KIT ROOM NEAR THE START'),loot(73.4,4.4,'transmitter'),
    loot(84.4,3,'transmitter'),
    loot(5,-20.4,'neural_core',{marked:true,infilVault:true,infilProtected:'red'}),loot(7,-20.4,'rifle_marksman',{infilVault:true,infilProtected:'red'}),
    loot(3.2,-19.6,'ammo_pack',{ammoRounds:8,infilProtected:'red'}),loot(10.8,-19.6,'ammo_pack',{ammoRounds:8,infilProtected:'red'}),loot(10.8,-15.6,'ammo_pack',{ammoRounds:8,infilProtected:'red'}),
    loot(3.2,-15.6,'medkit',{infilProtected:'red'}),loot(7,-15.6,'medkit',{infilProtected:'red'}),
  ];
  const exit={...L3_EXIT,r:1.45,depthArea:1};
  const rules={number:3,title:'Colour Cards',enemyDamage:12,dmgMul:1,enemyCooldownMs:2000,enemyWindupMs:600,firstGraceMs:0};
  return {
    number:3,seed:String(seed),title:'Colour Cards',theme:{floor:'#444f59',trim:'#6c7882'},depth:true,infiltrate:true,
    enemyDamage:rules.enemyDamage,dmgMul:1,enemyCooldownMs:rules.enemyCooldownMs,enemyWindupMs:rules.enemyWindupMs,firstGraceMs:0,
    rooms,floors,walls,boxes:COVER.map(b=>({...b})),lootBoxes,enemies:enemies(),corridors,deadEnds:[],doors,
    hazards:[],barrels:[],encounters:[],routeChoices:[],nodes:[],spawners:[],
    start:{...L3_START},exit,depthExits:[{...exit,cacheSpot:{x:exit.x-2,z:exit.z}}],depthStarts:[{...L3_START,depthArea:1}],
    depthLinks:[],extracts:[{...exit}],depthAreaRules:[rules],depthTerminals:[],
    infilProtected:L3_PROTECTED.map(r=>({...r,spawns:r.spawns.map(p=>({...p}))})),
    infil:{no:3,style:combat?'combat':'active',name:'COLOUR CARDS',sleeper:null,signs:[],spawns:L3_SPAWNS,cameras:combat?[]:L3_CAMERAS,lasers:combat?[]:L3_LASERS,
      lockdown:!combat,extractText:'EXTRACT · FAR EAST END',respawn:L3_RESPAWN,objective:objective3,
      keyNotice:{[L3_KEYS.blue]:'BLUE CARD · THE BLUE DOOR, SOUTH OF HALL B',[L3_KEYS.green]:'GREEN CARD · THE GREEN DOOR, NORTH OF HALL C',[L3_KEYS.red]:'RED CARD · THE KIT ROOM IS BACK BY THE START'},
      keyLine:{[L3_KEYS.red]:'red'},
      lines:{...INFIL_LINES,...L3_LINES,...(combat?COMBAT_LINES:{})}},
  };
}
registerInfilLevel({no:3,rooms:L3_ROOMS,corridors:L3_CORRIDORS,nodes:L3_NODES,areas:L3_AREAS,start:L3_START,exit:L3_EXIT,build});
