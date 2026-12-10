import {RULES,generateLevel} from './levels.js?v=2.28.116';
// Load the authored config after levels imports its original config snapshot.
import '../data/raid-ftue.js?v=2.28.116-ftue-opening-v1';

export const FTUE=globalThis.DATA.raidFtue;
export function ftueAssist(attempts){
  const n=Number(attempts);
  return FTUE.attempts[Number.isFinite(n)?Math.min(FTUE.attempts.length-1,Math.max(0,Math.floor(n))):0];
}
export function initFtueRound(round,launch,storage){
  if(!launch.ftue)return;
  let attempts=0;
  try{attempts=JSON.parse(storage.getItem('pr_ftue_v1'))?.attempts??0;}catch{}
  round.ftue=ftueAssist(attempts);
  applyFtueLevel(round);
}
// Graff playtest (Dec 2026): move, shoot, find the hostile, find BIT -- one room per lesson. The FTUE
// level is regenerated as three bare rooms (no seeded encounters, drums or crates): room 1 is empty,
// room 2 holds one unaware grunt, room 3 holds dormant BIT (the node) and the exit.
export const FTUE_LAYOUT=Object.freeze({id:'ftue',rooms:[{w:13,d:12},{w:12,d:12},{w:12,d:11}],
  dirs:[{x:-1,z:0},{x:0,z:-1}],spacing:[16,16]});
export function applyFtueLevel(round){
  if(!round.ftue)return;
  const cfg=round.ftue;
  if(round.level.number===1){
    const o=FTUE.opening;
    const level=round.level=generateLevel(1,round.seed,'bunker',false,false,FTUE_LAYOUT,false,{rooms:o.rooms,bare:true});
    const [first,fight,last]=level.rooms;
    // Room frame: f points along the route (toward the next room, or away from the previous one).
    const fwd=i=>i<level.rooms.length-1?level.rooms[i].doors.find(d=>!sameDir(d,level.rooms[i].incoming))??{x:0,z:-1}
      :{x:-level.rooms[i].incoming.x,z:-level.rooms[i].incoming.z};
    const at=(i,p)=>{const r=level.rooms[i],f=fwd(i),s={x:-f.z,z:f.x};
      return {x:round2(r.x+f.x*p.f+s.x*p.s),z:round2(r.z+f.z*p.f+s.z*p.s)};};
    level.start=at(0,o.start);
    const toward=(from,to)=>Math.atan2(to.x-from.x,to.z-from.z);
    const solo=at(1,o.solo),door={x:fight.x+fight.incoming.x*fight.w/2,z:fight.z+fight.incoming.z*fight.d/2};
    // The only enemy waits, unaware, deep in room 2: nothing can reach the player in room 1.
    level.enemies=[{id:'ftue-solo',kind:'enemy',type:'grunt',...solo,r:RULES.shooting.telegraphs.enemyRadius,
      health:o.soloHealth,speed:o.soloSpeed,active:true,aggro:false,ftueNoticeRadius:o.detectRadius,
      cooldownMs:o.enemyCooldownMs,facing:toward(solo,door)}];
    level.barrels=[];
    // Dormant BIT is the room-3 'node': the usual hold picks it up and opens the exit.
    level.nodes=[{id:'ftue-bit',...at(2,o.bit),r:.8,active:false,shielded:false,ftueBit:true}];
    Object.assign(level.exit,at(2,o.exit));
    level.boxes=[];
    level.lootBoxes=o.pickups.map(({f,s,...p})=>({id:'ftue-'+p.item,...at(2,{f,s}),...p,marked:true,revealed:true,collected:false}));
    level.shelves=[];level.junctions=[];level.encounters=[];level.spawners=[];level.hazards=[];level.doors=[];
    level.firstGraceMs=o.graceMs;level.ftueRooms={first,fight,last};
  }
  for(const e of round.level.enemies){e.health=Math.max(1,e.health*cfg.healthMul);e.speed*=cfg.speedMul;}
}
const sameDir=(a,b)=>!!a&&!!b&&a.x===b.x&&a.z===b.z;
const round2=v=>Math.round(v*100)/100;
