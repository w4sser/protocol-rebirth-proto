// Headless raid sim (docs/multiplayer-plan.md): the contract the co-op server relies on.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRaidSim,stepRaidSim,simDigest,emptyInput,levelFingerprint,removePlayer,TICK_HZ,TICK_MS} from '../raid-sim.mjs';
import {RULES} from '../levels.js';
import {takeDamage} from '../round.js';

const squad=n=>Array.from({length:n},(_,i)=>({id:`p${i+1}`,name:`OP-0${i+1}`}));
// Deterministic test driver: every player walks at and shoots the nearest live enemy.
function bot(sim,p){
  const input=emptyInput();let best=null,bd=Infinity;
  for(const e of sim.round.level.enemies){if(!(e.health>0)||e.sleeping)continue;const d=Math.hypot(e.x-p.position.x,e.z-p.position.z);if(d<bd){bd=d;best=e;}}
  if(best){const dx=(best.x-p.position.x)/bd,dz=(best.z-p.position.z)/bd;input.aim={x:dx,z:dz};if(bd>5)input.move={x:dx,z:dz};input.fire=bd<9||sim.tick%20===0;input.dash=(sim.tick+p.index*7)%90===0;}
  return input;
}
function run(seed,area,count,seconds=20){
  const sim=createRaidSim({seed,area,players:squad(count)}),digests=[],events={};
  for(let t=0;t<TICK_HZ*seconds&&!sim.round.over;t++){stepRaidSim(sim,sim.players.map(p=>bot(sim,p)));for(const e of sim.events)events[e.type]=(events[e.type]??0)+1;digests.push(simDigest(sim));}
  return {sim,digests,events};
}

for(const [area,count] of [['bunker',1],['bunker',3],['archipelago',2]])test(`same seed and inputs give the same raid, tick for tick (${area}, ${count} players)`,()=>{
  const a=run('mp-determinism',area,count),b=run('mp-determinism',area,count);
  assert.equal(a.digests.length,b.digests.length);
  for(let i=0;i<a.digests.length;i++)assert.equal(a.digests[i],b.digests[i],`diverged at tick ${i+1}`);
  assert.ok(a.events.shot>0,'the bots should have fired');
});
test('a different seed gives a different raid, and the fingerprint follows the level',()=>{
  const a=createRaidSim({seed:'seed-a'}),a2=createRaidSim({seed:'seed-a'}),b=createRaidSim({seed:'seed-b'});
  assert.equal(levelFingerprint(a.round.level),levelFingerprint(a2.round.level));
  assert.notEqual(levelFingerprint(a.round.level),levelFingerprint(b.round.level));
});
test('the sim owns its clock: fixed ticks, no wall time',()=>{
  const sim=createRaidSim({seed:'clock',startMs:5000});
  for(let i=0;i<TICK_HZ;i++)stepRaidSim(sim,[emptyInput()]);
  assert.equal(sim.tick,TICK_HZ);assert.equal(sim.now,5000+Math.round(TICK_HZ*TICK_MS));
});
test('each player moves and shoots from their own input',()=>{
  const sim=createRaidSim({seed:'inputs',players:squad(2)}),[a,b]=sim.players,startA={...a.position},startB={...b.position};
  assert.notDeepEqual(startA,startB,'players spawn apart');
  let moved=0;
  for(const dir of [{x:1,z:0},{x:-1,z:0},{x:0,z:1},{x:0,z:-1}]){
    const s=createRaidSim({seed:'inputs',players:squad(2)});
    for(let i=0;i<TICK_HZ;i++)stepRaidSim(s,[{...emptyInput(),move:dir},emptyInput()]);
    moved=Math.max(moved,Math.hypot(s.players[0].position.x-startA.x,s.players[0].position.z-startA.z));
    assert.ok(Math.hypot(s.players[1].position.x-startB.x,s.players[1].position.z-startB.z)<.5,'the idle player stays put');
  }
  assert.ok(moved>1,`player 1 should walk at least 1 m in a second in some direction, got ${moved}`);
  const shooters=new Set();
  for(let i=0;i<TICK_HZ;i++){stepRaidSim(sim,[emptyInput(),{...emptyInput(),aim:{x:0,z:-1},fire:true}]);for(const e of sim.events)if(e.type==='shot')shooters.add(e.player);}
  assert.deepEqual([...shooters],['p2']);
});
test('health, bags and death are per player; the raid goes on until everyone is out',()=>{
  const sim=createRaidSim({seed:'per-player',players:squad(2)}),[a,b]=sim.players;
  takeDamage(a.view,30,sim.now);
  assert.equal(a.own.health,70);assert.equal(b.own.health,100);
  a.own.bag.scrap=2;takeDamage(a.view,1000,sim.now);
  assert.equal(a.own.over,true);assert.equal(a.own.reason,'death');assert.equal(a.own.lost.scrap,2);
  stepRaidSim(sim,[]);
  assert.equal(sim.round.over,false,'one dead player does not end the raid');
  assert.equal(b.view.over,false);
  assert.ok(removePlayer(sim,'p2'));
  stepRaidSim(sim,[]);
  assert.equal(sim.round.over,true);assert.ok(sim.events.some(e=>e.type==='over'));
});
test('enemies fight the nearest living player and their shots hurt only the player they hit',()=>{
  const sim=createRaidSim({seed:'targets',players:squad(2)}),[a,b]=sim.players,level=sim.round.level;
  const room=level.rooms[0];
  level.enemies.length=0;level.walls.length=0;level.boxes.length=0;
  a.position.x=room.x-2;a.position.z=room.z;b.position.x=room.x+40;b.position.z=room.z+40;
  level.floors.push({x:room.x,z:room.z,w:200,d:200});
  level.enemies.push({id:'foe',kind:'enemy',type:'grunt',x:room.x-2,z:room.z+4,r:.48,health:50,speed:0,aggro:true,depthArea:1});
  for(let i=0;i<TICK_HZ*12&&a.own.health===100;i++)stepRaidSim(sim,[]);
  assert.equal(level.enemies[0].targetPlayer,'p1');
  assert.ok(a.own.health<100,'the near player takes the hit');
  assert.equal(b.own.health,100,'the far player is untouched');
});
test('enemy health scales with squad size',()=>{
  const solo=createRaidSim({seed:'scale',players:squad(1)}),four=createRaidSim({seed:'scale',players:squad(4)});
  const total=s=>s.round.level.enemies.reduce((n,e)=>n+e.health,0);
  assert.ok(total(four)>total(solo)*(1+2*RULES.coop.enemyHealthPerExtraPlayer));
  assert.equal(solo.round.level.enemies.length,four.round.level.enemies.length);
});
test('each player extracts on their own by standing in the beam',()=>{
  const sim=createRaidSim({seed:'extract',players:squad(2)}),[a,b]=sim.players,exit=sim.round.level.exit;
  sim.round.level.enemies.length=0;
  a.position.x=exit.x;a.position.z=exit.z;a.own.bag.scrap=3;
  for(let i=0;i<TICK_HZ*3&&!a.own.over;i++)stepRaidSim(sim,[]);
  assert.equal(a.own.over,true);assert.ok(['extract','complete'].includes(a.own.reason));assert.equal(a.own.extracted.scrap,3);
  assert.equal(b.own.over,false);assert.equal(sim.round.over,false);
});
test('raid-sim stays headless: no DOM, Three.js, wall clock or unseeded randomness',()=>{
  const src=readFileSync(new URL('../raid-sim.mjs',import.meta.url),'utf8').replace(/\/\/.*$/gm,'');
  for(const banned of ['document.','window.','localStorage','Date.now','performance.now','Math.random','three.module','requestAnimationFrame'])assert.ok(!src.includes(banned),`raid-sim.mjs must not use ${banned}`);
});
