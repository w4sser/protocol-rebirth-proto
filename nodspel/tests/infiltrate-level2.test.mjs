// PRB-14 PR8 INFILTRATE level 2 "Pressure Vessel": geometry, objective, the bypass, the sealed archive, respawn.
import test from 'node:test';
import assert from 'node:assert/strict';
import {RULES} from '../levels.js';
import {buildInfiltrateLevel,infilObjective,infilAreaAt,infilGuidePath,hasInfilLevel,infilLevelNumbers,hangarPhase,doorRequirement} from '../infiltrate-level.js';
import {L2_START,L2_EXIT,L2_ROOMS} from '../infiltrate-level2.js';
import {createRound,doorSolids,hitEnemy} from '../round.js';
import {initDepthRound} from '../depth-raid.js';
import {stepStealth,triggerAlarm,STEALTH} from '../stealth.js';
import {createGadgets} from '../infiltrate-gadgets.js';

const R=RULES.playerRadius;
function reachSet(level,start){
  const solids=[...level.walls,...level.boxes,...doorSolids(level)];
  const onFloor=(x,z)=>[[0,0],[R,R],[-R,R],[R,-R],[-R,-R]].every(([dx,dz])=>level.floors.some(f=>Math.abs(x+dx-f.x)<=f.w/2&&Math.abs(z+dz-f.z)<=f.d/2));
  const free=(x,z)=>onFloor(x,z)&&!solids.some(o=>Math.abs(x-o.x)<o.w/2+R&&Math.abs(z-o.z)<o.d/2+R);
  const step=.25,key=(i,j)=>`${i},${j}`,seen=new Set(),q=[[Math.round(start.x/step),Math.round(start.z/step)]];seen.add(key(...q[0]));
  while(q.length){const [i,j]=q.pop();for(const [di,dj] of [[1,0],[-1,0],[0,1],[0,-1]]){const a=i+di,b=j+dj,k=key(a,b);if(seen.has(k)||!free(a*step,b*step))continue;seen.add(k);q.push([a,b]);}}
  return p=>{for(let di=-3;di<=3;di++)for(let dj=-3;dj<=3;dj++)if(seen.has(key(Math.round(p.x/step)+di,Math.round(p.z/step)+dj)))return true;return false;};
}
function setup(){const round=createRound('l2',0);initDepthRound(round,true,0,{infiltrate:true,infilLevel:2});return {round,st:round.stealth,g:round.gadgets,level:round.level};}

test('level 2 is registered and ?level=2 builds the Pressure Vessel; unknown levels do not exist',()=>{
  assert.ok(hasInfilLevel(1)&&hasInfilLevel(2)&&!hasInfilLevel(9));assert.deepEqual(infilLevelNumbers().slice(0,2),[1,2]);
  const {level,round}=setup();assert.equal(level.number,2);assert.equal(level.infil.no,2);assert.equal(level.infil.lockdown,false);
  assert.equal(round.gadgets.cameras.length,1);assert.equal(round.gadgets.lasers.length,1);
});
test('level 2: every room is reachable except the archive (JACK/hack door); the exit is never locked; the bypass reaches the exit side',()=>{
  const {level}=setup(),reach=reachSet(level,L2_START);
  for(const r of L2_ROOMS.filter(r=>r.id!=='arkiv'))assert.ok(reach({x:(r.x0+r.x1)/2,z:(r.z0+r.z1)/2}),`room ${r.id} reachable`);
  assert.ok(reach(L2_EXIT),'exit reachable with no key');
  assert.ok(!reach({x:25,z:-16}),'archive sealed behind its door');
  level.doors.find(d=>d.infilVaultDoor).locked=false;assert.ok(reachSet(level,L2_START)({x:25,z:-16}),'door open: archive reachable');
  // bypass: with the corridor's main mouth blocked (JUNCTION->CORRIDOR walled) the side route still gets you to the exit side
  const lv=setup().level;lv.walls.push({x:13,z:0,w:2,d:4,h:2});
  const r2=reachSet(lv,L2_START);assert.ok(r2({x:32,z:5}),'bypass lands in the corridor south door');
});
test('level 2 guide and objective: archive first (skippable), then the east exit; areas resolve',()=>{
  const {round}=setup();
  assert.equal(infilAreaAt(L2_START),'start');assert.equal(infilAreaAt({x:25,z:-15}),'arkiv');assert.equal(infilAreaAt({x:22,z:0}),'korridor');
  let o=infilObjective(round,L2_START);assert.equal(o.id,'archive');assert.equal(o.step,1);assert.equal(o.total,2);assert.ok(o.optional?.text);
  const path=infilGuidePath(L2_START,{x:25,z:-9.2});assert.deepEqual(path.at(-1),{x:25,z:-9.2});assert.ok(path.length>=3);
  round.level.doors.find(d=>d.infilVaultDoor).locked=false;assert.match(infilObjective(round,L2_START).text,/TAKE THE LOOT/);
  round.level.lootBoxes.find(b=>b.infilProtected==='arkiv').collected=true;
  o=infilObjective(round,L2_START);assert.equal(o.id,'extract');assert.equal(o.step,2);assert.deepEqual({x:o.point.x,z:o.point.z},L2_EXIT);
  const toExit=infilGuidePath(L2_START,L2_EXIT);assert.ok(toExit.length>=3);
});
test('level 2 archive door speaks as ARCHIVE; alarm: no hangar lockdown, bulkhead seals the archive, exit stays open',()=>{
  const {round,st,level}=setup(),door=level.doors.find(d=>d.infilVaultDoor);
  assert.match(doorRequirement(round,door,{jack:true}).label,/^ARCHIVE/);
  const p={x:20,z:0};triggerAlarm(round,st,'radio',0,p);
  assert.ok(level.doors.find(d=>d.infilBulkhead==='arkiv').locked,'archive sealed by the alarm');
  for(let t=0;t<STEALTH.alarm.lockdownMs+5000;t+=500){round.gameNow=t;stepStealth(round,st,p,t,.5);}
  assert.equal(st.alarm.sealed,false,'no lockdown on level 2');assert.notEqual(round.depth.extractOpen,false);assert.equal(hangarPhase(round,70000).phase,'open');
  assert.equal(infilObjective(round,p).id,'extract','sealed archive: objective is simply the exit');
});
test('respawn: a downed junction/corridor guard is warned 3 s ahead and rebuilt at its post after 25 s; not while you stand there',()=>{
  const {round,st,level}=setup(),g=level.enemies.find(e=>e.id==='p2-kor-a'),away={x:-8,z:0};
  assert.ok(g.home,'corridor guards carry a rebuild template');assert.equal(level.enemies.find(e=>e.id==='p2-warden').home,undefined,'the warden is not rebuilt');
  assert.equal(level.enemies.find(e=>e.id==='p2-side').home,undefined,'side room: no respawn');
  round.gameNow=1000;hitEnemy(round,g.id,1000,99,away);
  const ev=[];for(let t=1000;t<=1000+25000+200;t+=100){round.gameNow=t;for(const x of stepStealth(round,st,away,t,.1))ev.push(x);}
  const w=ev.find(x=>x.type==='respawn-warning'),r=ev.find(x=>x.type==='respawned');
  assert.ok(w&&r,'warned and respawned');assert.ok(r.at-w.at>=2900&&r.at-w.at<=3200,`warned ~3 s ahead (${r.at-w.at})`);assert.ok(r.at>=1000+25000,'not before 25 s');
  const ng=r.enemies[0];assert.ok(ng.health>0&&!['alert','hunt','dead'].includes(ng.stealth.state)&&ng.id!==g.id&&ng.home);
  // standing on the post delays it
  const {round:r2,st:s2,level:l2}=setup(),g2=l2.enemies.find(e=>e.id==='p2-kor-a'),on={x:g2.route[0].x,z:g2.route[0].z+3};
  r2.gameNow=0;hitEnemy(r2,g2.id,0,99,on);let spawned=false;
  for(let t=0;t<40000;t+=100){r2.gameNow=t;if(stepStealth(r2,s2,on,t,.1).some(x=>x.type==='respawned'))spawned=true;}
  assert.equal(spawned,false,'never rebuilt in your face');
});
test('level 1 is untouched by level 2: same guards, vault, lockdown and no respawn',()=>{
  const round=createRound('l1',0);initDepthRound(round,true,0,{infiltrate:true});
  assert.equal(round.level.number,1);assert.equal(round.level.enemies.some(e=>e.home),false);assert.notEqual(round.level.infil.lockdown,false);
  assert.equal(infilObjective(round,{x:-2,z:2.6}).id,'card');
});
