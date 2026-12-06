// PRB-14 PR9 INFILTRATE level 3 "Colour Cards" + ?style=combat on levels 2 and 3.
import test from 'node:test';
import assert from 'node:assert/strict';
import {RULES} from '../levels.js';
import {buildInfiltrateLevel,infilObjective,infilAreaAt,infilGuidePath,hasInfilLevel,infilLevelNumbers,hangarPhase,doorRequirement,DOOR_COLORS} from '../infiltrate-level.js';
import {L3_START,L3_EXIT,L3_ROOMS,L3_KEYS} from '../infiltrate-level3.js';
import {createRound,doorSolids,hitEnemy,stepDoors} from '../round.js';
import {initDepthRound} from '../depth-raid.js';
import {stepStealth,triggerAlarm,STEALTH,guardSees,stealthObstacles} from '../stealth.js';
import {tryJack} from '../infiltrate-gadgets.js';
import {createInfilKit,ammoLeft} from '../infiltrate-kit.js';

const R=RULES.playerRadius;
function reachSet(level,start){
  const solids=[...level.walls,...level.boxes,...doorSolids(level)];
  const onFloor=(x,z)=>[[0,0],[R,R],[-R,R],[R,-R],[-R,-R]].every(([dx,dz])=>level.floors.some(f=>Math.abs(x+dx-f.x)<=f.w/2&&Math.abs(z+dz-f.z)<=f.d/2));
  const free=(x,z)=>onFloor(x,z)&&!solids.some(o=>Math.abs(x-o.x)<o.w/2+R&&Math.abs(z-o.z)<o.d/2+R);
  const step=.25,key=(i,j)=>`${i},${j}`,seen=new Set(),q=[[Math.round(start.x/step),Math.round(start.z/step)]];seen.add(key(...q[0]));
  while(q.length){const [i,j]=q.pop();for(const [di,dj] of [[1,0],[-1,0],[0,1],[0,-1]]){const a=i+di,b=j+dj,k=key(a,b);if(seen.has(k)||!free(a*step,b*step))continue;seen.add(k);q.push([a,b]);}}
  return p=>{for(let di=-3;di<=3;di++)for(let dj=-3;dj<=3;dj++)if(seen.has(key(Math.round(p.x/step)+di,Math.round(p.z/step)+dj)))return true;return false;};
}
function setup(level=3,style){const round=createRound('l3',0);initDepthRound(round,true,0,{infiltrate:true,infilLevel:level,infilStyle:style});return {round,st:round.stealth,g:round.gadgets,level:round.level};}
const door=(level,id)=>level.doors.find(d=>d.id===id);

test('level 3 is registered; ?level=3 builds Colour Cards with a lockdown, 2 cameras, a laser and 3 colour doors',()=>{
  assert.ok(hasInfilLevel(3)&&!hasInfilLevel(4));assert.deepEqual(infilLevelNumbers().slice(0,3),[1,2,3]);
  const {level,round}=setup();assert.equal(level.number,3);assert.equal(level.infil.style,'active');assert.notEqual(level.infil.lockdown,false);
  assert.equal(round.gadgets.cameras.length,2);assert.equal(round.gadgets.lasers.length,1);
  for(const c of ['red','green','blue']){const d=door(level,`infil-door-${c}`);assert.ok(d.locked&&d.key===L3_KEYS[c]&&d.infilColor===c);assert.ok(door(level,`infil-bh-${c}`).infilKeyDoor===d.id);}
  assert.ok(level.lootBoxes.filter(b=>b.infilCard).map(b=>b.infilColor).sort().join()==='blue,green,red');
  assert.ok(level.enemies.length>=14,'more guards than level 2');
});
test('level 3 is long: the spine is > 90 m, much longer than level 2',()=>{
  const path=infilGuidePath(L3_START,L3_EXIT);let len=0;for(let i=1;i<path.length;i++)len+=Math.hypot(path[i].x-path[i-1].x,path[i].z-path[i-1].z);
  assert.ok(len>=90,`spine ${len}`);
  const p2=(()=>{setup(2);return infilGuidePath({x:-8,z:0},{x:44,z:0});})();let l2=0;for(let i=1;i<p2.length;i++)l2+=Math.hypot(p2[i].x-p2[i-1].x,p2[i].z-p2[i-1].z);
  setup(3);assert.ok(len>l2*1.5,`${len} vs ${l2}`);
});
test('level 3 reachability: the spine is open up to the blast door; everything else needs its door; the exit is behind the blast door only',()=>{
  const {level}=setup(),reach=reachSet(level,L3_START);
  for(const id of ['start','a'])assert.ok(reach(room(id)),id);
  for(const id of ['b','c','d','ut','red','blue','green'])assert.ok(!reach(room(id)),`${id} is behind a door`);
  door(level,'infil-blast').locked=false;
  let r=reachSet(level,L3_START);for(const id of ['b','c','d','ut'])assert.ok(r(room(id)),`${id} after the blast door`);assert.ok(r(L3_EXIT));
  for(const id of ['red','blue','green'])assert.ok(!r(room(id)),`${id} still needs its card`);
  for(const c of ['red','blue','green'])door(level,`infil-door-${c}`).locked=false;
  r=reachSet(level,L3_START);for(const id of ['red','blue','green'])assert.ok(r(room(id)),`${id} open`);
});
const room=id=>{const r=L3_ROOMS.find(x=>x.id===id);return {x:(r.x0+r.x1)/2,z:(r.z0+r.z1)/2};};

test('cards: a card opens only its own door on walk-up and is spent; door labels name the colour',()=>{
  const {round,level}=setup();round.keys=[L3_KEYS.blue];
  stepDoors(round,{x:7,z:-10.5},0);assert.ok(door(level,'infil-door-red').locked,'blue card does not open red');
  stepDoors(round,{x:28,z:7.2},0);assert.ok(!door(level,'infil-door-blue').locked,'blue opens blue');assert.equal(round.keys.length,0,'card spent');
  const req=doorRequirement(round,door(level,'infil-door-green'));assert.equal(req.kind,'green');assert.match(req.label,/GREEN/);assert.ok(DOOR_COLORS.green&&DOOR_COLORS.red&&DOOR_COLORS.blue);
  round.keys=[L3_KEYS.green];assert.equal(doorRequirement(round,door(level,'infil-door-green')).have,true);
  assert.match(doorRequirement(round,door(level,'infil-blast'),{jack:true}).label,/^BLAST/);
});
test('alarm: unopened colour rooms seal, an opened one stays open, the hangar locks down; combat style never seals',()=>{
  const {round,st,level}=setup();round.keys=[L3_KEYS.blue];stepDoors(round,{x:28,z:7.2},0);
  triggerAlarm(round,st,'radio',0,{x:40,z:0});
  assert.ok(door(level,'infil-bh-red').locked&&door(level,'infil-bh-green').locked,'red and green sealed');
  assert.ok(!door(level,'infil-bh-blue').locked,'blue was opened: stays open');
  for(let t=0;t<STEALTH.alarm.lockdownMs+1000;t+=500){round.gameNow=t;stepStealth(round,st,{x:40,z:0},t,.5);}
  assert.equal(st.alarm.sealed,true,'hangar lock like level 1');assert.ok(door(level,'infil-hangar-seal').locked);assert.equal(hangarPhase(round,STEALTH.alarm.lockdownMs+500).phase,'sealed');
  // the player standing inside the room keeps it open
  const b=setup(),inside={x:7,z:-18};triggerAlarm(b.round,b.st,'radio',0,inside);assert.ok(!door(b.level,'infil-bh-red').locked,'inside the red room: not sealed');
});
test('hangar lock is JACK-able from the corridor side (door turned on its side)',()=>{
  const {round,st,g,level}=setup();round.gameNow=0;triggerAlarm(round,st,'radio',0,{x:60,z:0});
  for(let t=0;t<STEALTH.alarm.lockdownMs+1000;t+=500){round.gameNow=t;stepStealth(round,st,{x:70,z:0},t,.5);}
  assert.ok(door(level,'infil-hangar-seal').locked);const p={x:75,z:0},t=STEALTH.alarm.lockdownMs+1000;
  const r=tryJack(round,g,p,t);assert.ok(r.ok&&r.target.kind==='seal',JSON.stringify(r));
});
test('blast door: JACK or hold-hack (spine door turned on its side), and JACK from the west side picks the door',()=>{
  const {round,g,level}=setup(),bd=door(level,'infil-blast');assert.ok(bd.locked&&bd.infilVaultDoor);
  const r=tryJack(round,g,{x:15.4,z:0},0);assert.ok(r.ok&&r.target.kind==='door',JSON.stringify(r));assert.ok(!bd.locked);
});
test('level 3 objective: blast door first, then the exit; a red card turns it into the walk back; looted red room or alarm drops it',()=>{
  const {round,level}=setup();
  let o=infilObjective(round,L3_START);assert.equal(o.id,'blast');assert.equal(o.step,1);assert.equal(o.total,2);assert.match(o.optional.text,/BLUE CARD/);
  door(level,'infil-blast').locked=false;
  o=infilObjective(round,L3_START);assert.equal(o.id,'extract');assert.deepEqual({x:o.point.x,z:o.point.z},L3_EXIT);assert.match(o.optional.text,/RED CARD/);
  round.keys=[L3_KEYS.red];o=infilObjective(round,{x:70,z:0});assert.equal(o.id,'red');assert.match(o.text,/BACK/);assert.equal(o.point.x,7);assert.match(o.optional.text,/EXIT/);
  const path=infilGuidePath({x:70,z:0},o.point);assert.ok(path.length>=5,'guide leads all the way back');
  round.keys=[];door(level,'infil-door-red').locked=false;o=infilObjective(round,{x:7,z:-6});assert.equal(o.id,'red');assert.match(o.text,/TAKE THE KIT/);
  level.lootBoxes.find(b=>b.infilProtected==='red').collected=true;assert.equal(infilObjective(round,{x:7,z:-6}).id,'extract');
  assert.equal(infilAreaAt({x:7,z:-18}),'red');assert.equal(infilAreaAt({x:50,z:-15}),'green');assert.equal(infilAreaAt({x:28,z:15}),'blue');assert.equal(infilAreaAt({x:17,z:0}),'c-ab');
});
test('protected rooms: green and red loot each send their own hunt wave; the red hunters come from behind (the start room)',()=>{
  const {round,st,level}=setup();const p={x:7,z:-19};round.gameNow=0;
  level.lootBoxes.find(b=>b.infilProtected==='red').collected=true;
  const ev=[];for(let t=0;t<3000;t+=100){round.gameNow=t;for(const e of stepStealth(round,st,p,t,.1))ev.push(e);}
  const w=ev.find(e=>e.type==='hunt-warning');assert.equal(w.room,'red');assert.equal(w.count,4);assert.ok(w.x<0,'from the start room');
  assert.equal(level.enemies.filter(e=>e.infilHunter).length,4);
  assert.equal(st.hunts.green,undefined);
});
test('respawn on the spine: hub/halls are rebuilt, the colour-room guards and the warden are not',()=>{
  const {level}=setup();
  for(const id of ['p3-a1','p3-b1','p3-c1','p3-d1'])assert.ok(level.enemies.find(e=>e.id===id).home,id);
  for(const id of ['p3-warden','p3-blue','p3-green','p3-red']){const e=level.enemies.find(x=>x.id===id);assert.ok(id==='p3-warden'?e.home!==undefined:e.home===undefined,id);}
});

// ---- ?style=combat ----
test('combat style on level 3: every door open, no lasers or cameras, no lockdown, normal ammo, guards see all round without cones',()=>{
  const {round,level,st}=setup(3,'combat');
  assert.equal(level.infil.style,'combat');assert.equal(level.doors.filter(d=>d.locked).length,0);assert.equal(round.gadgets.cameras.length,0);assert.equal(round.gadgets.lasers.length,0);assert.equal(level.infil.lockdown,false);
  const kit=createInfilKit(true);assert.equal(ammoLeft(kit.weapons.mp),Infinity);assert.equal(ammoLeft(createInfilKit().weapons.mp),24);
  // a guard with its back to you still notices you inside 7.5 m, but not beyond
  const g=level.enemies.find(e=>e.id==='p3-b3'),obs=stealthObstacles(level);g.facing=Math.PI/2; // faces east, player to the west
  const near={x:g.x-5,z:g.z+1},far={x:g.x-9,z:g.z+1};
  assert.equal(guardSees(g,near,obs,round),true);assert.equal(guardSees(g,far,obs,round),false);
  const a=setup(3).level.enemies.find(e=>e.id==='p3-b3');a.facing=Math.PI/2;assert.equal(guardSees(a,{x:a.x-5,z:a.z+1},stealthObstacles(setup(3).level),setup(3).round),false,'active style: cones decide');
  // seen = alert at once, but no radio and so no alarm
  g.facing=Math.PI/2;round.gameNow=0;for(let t=0;t<1500;t+=50){round.gameNow=t;stepStealth(round,st,near,t,.05);}
  assert.ok(['alert','search'].includes(g.stealth.state));assert.equal(st.alarm,null,'combat style never raises the alarm');
  assert.match(infilObjective(round,L3_START).text,/EXTRACT/);
});
test('combat style on level 2 opens the archive door and drops cameras/lasers; ?style is ignored on level 1 (build with no style)',()=>{
  const c=setup(2,'combat');assert.equal(c.level.doors.filter(d=>d.locked).length,0);assert.equal(c.round.gadgets.cameras.length,0);assert.equal(c.level.infil.style,'combat');
  const a=setup(2);assert.equal(a.level.infil.style,'active');assert.ok(a.level.doors.find(d=>d.infilVaultDoor).locked);
  const one=buildInfiltrateLevel('x',1,'combat');assert.equal(one.infil.style,undefined);assert.ok(one.doors.find(d=>d.infilGate).locked);
});
