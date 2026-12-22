// Enemies press once they have seen the player (Robert, 22 Dec 2026; data/raid-aggression.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import {createRound} from '../round.js';
import {createCombat,stepCombat,chaseSpeed} from '../combat.js';
import {initDepthRound,stepDepthRaid} from '../depth-raid.js';
import {DEAD_AIR,DA_EXIT} from '../dead-air-level.js';
import {RULES} from '../levels.js';

const A=globalThis.DATA.raidAggression,DT=1/30;
const grunt=(id,x,z,extra={})=>({id,kind:'enemy',type:'grunt',x,z,r:.48,health:9,speed:1,rangeMul:1,cooldownMul:1,standoff:3.5,facing:0,active:true,...extra});
function arena(enemies,extra={}){
  const round=createRound('aggression',0);
  Object.assign(round.level,{rooms:[{x:0,z:0,w:40,d:40,doors:[]}],floors:[{x:0,z:0,w:40,d:40}],walls:[],boxes:[],nodes:[],hazards:[],spawners:[],barrels:[],shelves:[],start:{x:0,z:0},firstGraceMs:0,enemies,...extra});
  const combat=createCombat(round.level,0);
  let now=0;
  return {round,combat,get now(){return now;},run(ms,player,obstacles=[]){for(const end=now+ms;now<end-1e-6;){now+=DT*1000;stepCombat(round,combat,typeof player==='function'?player(now):player,now,DT,obstacles);}}};
}
test('an awake enemy chases faster than it walks, but never as fast as the operator runs',()=>{
  for(const speed of [.8,1,1.2,2.2])assert.ok(chaseSpeed({speed})>speed&&chaseSpeed({speed})<RULES.playerStats.base.speed);
  const a=arena([grunt('a',0,0,{aggro:true})]);a.run(1000,{x:0,z:12});
  assert.ok(Math.abs(a.round.level.enemies[0].z-A.chaseMin)<.15,`moved ${a.round.level.enemies[0].z}`);
});
test('the one who sees you calls awake neighbours in its line of sight, not sleepers, not through walls, and the call does not spread',()=>{
  const list=[grunt('caller',0,0,{aggro:true}),grunt('near',5,0),grunt('walled',-5,0),grunt('sleeper',0,-5,{sleeping:true}),grunt('chain',5+A.callRadius-1,0)];
  const a=arena(list,{});const wall=[{x:-2.5,z:0,w:.4,d:4}],player={x:0,z:18};
  a.run(100,player,wall);
  assert.ok(list[1].alertAt!=null&&!list[1].aggro,'startled first');
  a.run(A.callMs+100,player,wall);
  assert.equal(list[1].aggro,true);
  for(const i of [2,3,4])assert.ok(!list[i].aggro&&list[i].alertAt==null,list[i].id);
});
test('nothing notices the player sooner than before on its own',()=>{
  const a=arena([grunt('far',0,0)]);a.run(2000,{x:0,z:RULES.combat.detectRange+.5});
  assert.ok(!a.round.level.enemies[0].aggro);assert.equal(a.round.level.enemies[0].z,0);
});
test('the warning keeps its full length, the line follows the player and then freezes for lockMs before the burst',()=>{
  const a=arena([grunt('a',0,0,{aggro:true,standoff:9})]),e=a.round.level.enemies[0],player=now=>({x:now/1000*2,z:5});
  while(e.windupAt==null)a.run(30,player);
  const start=a.now,fire=e.windupAt;assert.ok(fire-start>=RULES.encounters.telegraphMs-40);
  const first=e.attackTarget.x;a.run(fire-A.lockMs-start-40,player);
  assert.ok(e.attackTarget.x>first+.5,'tracks');
  a.run(80,player);const locked={...e.attackTarget};a.run(A.lockMs-120,player);
  assert.deepEqual(e.attackTarget,locked,'locked');assert.equal(a.combat.projectiles.length,0);
  a.run(120,player);assert.equal(a.combat.projectiles.length,A.burstDegrees.length);
});
test('stepping aside after the lock avoids the whole burst; standing still does not',()=>{
  const hurt=dodge=>{const a=arena([grunt('a',0,0,{aggro:true,standoff:9})]),e=a.round.level.enemies[0],p={x:0,z:5};
    while(e.windupAt==null)a.run(30,p);
    const lock=e.windupAt-A.lockMs;let last=a.now;
    a.run(e.windupAt+900-a.now,now=>{if(dodge&&now>lock+150)p.x+=RULES.playerStats.base.speed*(now-last)/1000;last=now;return p;});
    return 100-a.round.health;};
  assert.equal(hurt(true),0);assert.ok(hurt(false)>0);
});
test('walking into the next room does not freeze an enemy that is already hunting',()=>{
  const rooms=[{x:0,z:0,w:10,d:10,doors:[]},{x:0,z:15,w:10,d:10,doors:[]}];
  const a=arena([grunt('hunter',0,0,{aggro:true}),grunt('idle',4,19.5)],{rooms,start:{x:0,z:4}});
  a.run(200,{x:0,z:9});const z=a.round.level.enemies[0].z;
  a.run(1000,{x:0,z:12});
  assert.ok(a.round.level.enemies[0].z>z+1.5,'keeps coming');
  assert.ok(!a.round.level.enemies[1].aggro,'the room\'s own enemy still waits out the arrival grace');
});
test('FTUE raids keep the old, gentle enemies',()=>{
  const a=arena([grunt('a',0,0,{aggro:true}),grunt('b',4,0)]);a.round.ftue={damageMul:1};a.run(1000,{x:0,z:12});
  assert.ok(a.round.level.enemies[0].z<1.05);assert.ok(!a.round.level.enemies[1].alertAt);
});
test('DEAD AIR: hits scale with damageMul under the one-hit cap, and stand rushers run after emergeMs',()=>{
  const round=createRound('aggression-da',0);initDepthRound(round,true,0,{deadAir:true});
  const level=round.level;assert.equal(level.dmgMul,DEAD_AIR.damageMul);assert.equal(level.enemyDamage,Math.round(12*DEAD_AIR.damageMul));
  assert.ok(RULES.encounters.patrol.damagePct*level.dmgMul<=RULES.encounters.maxHitFraction);
  const combat=createCombat(level,0),solids=[...level.walls,...level.boxes],F=DEAD_AIR.finalStand,p={...DA_EXIT};
  level.enemies=level.enemies.filter(e=>e.deadAirStand);
  let now=0;const go=ms=>{for(const end=now+ms;now<end;){now+=DT*1000;stepDepthRaid(round,now,p);stepCombat(round,combat,p,now,DT,solids);}};
  go(100);const up=level.enemies.filter(e=>e.active!==false);assert.equal(up.length,F.waves[0].count);
  const from=up.map(e=>({x:e.x,z:e.z}));go(F.emergeMs-200);
  assert.ok(up.every((e,i)=>e.x===from[i].x&&e.z===from[i].z),'still emerging');
});
