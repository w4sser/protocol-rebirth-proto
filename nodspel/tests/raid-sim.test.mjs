// Headless raid sim (docs/multiplayer-plan.md step 1a): the contract a co-op server relies on.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRaidSim,stepRaidSim,simDigest,emptyInput,TICK_HZ,TICK_MS} from '../raid-sim.mjs';

// Deterministic test driver: walk at and shoot the nearest live enemy, dash now and then.
function bot(sim){
  const p=sim.players[0],input=emptyInput();let best=null,bd=Infinity;
  for(const e of sim.round.level.enemies){if(!(e.health>0))continue;const d=Math.hypot(e.x-p.position.x,e.z-p.position.z);if(d<bd){bd=d;best=e;}}
  if(best){const dx=(best.x-p.position.x)/bd,dz=(best.z-p.position.z)/bd;input.aim={x:dx,z:dz};if(bd>5)input.move={x:dx,z:dz};input.fire=bd<9;input.dash=sim.tick%90===0;}
  return input;
}
function run(seed,area,seconds=20,driver=bot){
  const sim=createRaidSim({seed,area}),digests=[],events={};
  for(let t=0;t<TICK_HZ*seconds&&!sim.round.over;t++){stepRaidSim(sim,[driver(sim)]);for(const e of sim.events)events[e.type]=(events[e.type]??0)+1;digests.push(simDigest(sim));}
  return {sim,digests,events};
}

for(const area of ['bunker','archipelago'])test(`same seed and inputs give the same raid, tick for tick (${area})`,()=>{
  const a=run('mp-determinism',area),b=run('mp-determinism',area);
  assert.equal(a.digests.length,b.digests.length);
  for(let i=0;i<a.digests.length;i++)assert.equal(a.digests[i],b.digests[i],`diverged at tick ${i+1}`);
});
test('a different seed gives a different raid',()=>{
  assert.notEqual(run('seed-a','bunker',2).digests.at(-1),run('seed-b','bunker',2).digests.at(-1));
});
test('the sim owns its clock: fixed ticks, no wall time',()=>{
  const sim=createRaidSim({seed:'clock',startMs:5000});
  for(let i=0;i<TICK_HZ;i++)stepRaidSim(sim,[emptyInput()]);
  assert.equal(sim.tick,TICK_HZ);assert.equal(sim.now,5000+Math.round(TICK_HZ*TICK_MS));
});
test('move input walks the player and fire input reports a shot event',()=>{
  const sim=createRaidSim({seed:'inputs'}),start={...sim.players[0].position};
  let moved=0,shots=0;
  for(const dir of [{x:1,z:0},{x:-1,z:0},{x:0,z:1},{x:0,z:-1}]){
    const s=createRaidSim({seed:'inputs'});
    for(let i=0;i<TICK_HZ;i++)stepRaidSim(s,[{...emptyInput(),move:dir}]);
    moved=Math.max(moved,Math.hypot(s.players[0].position.x-start.x,s.players[0].position.z-start.z));
  }
  assert.ok(moved>1,`player should walk at least 1 m in a second in some direction, got ${moved}`);
  for(let i=0;i<TICK_HZ;i++){stepRaidSim(sim,[{...emptyInput(),aim:{x:0,z:-1},fire:true}]);shots+=sim.events.filter(e=>e.type==='shot').length;}
  assert.ok(shots>=1);
  assert.deepEqual(sim.players[0].position,start,'firing alone must not move the player');
});
test('idle input never ends a fresh raid early and a finished raid stops stepping',()=>{
  const sim=createRaidSim({seed:'idle'});
  for(let i=0;i<TICK_HZ*3;i++)stepRaidSim(sim,[]);
  assert.equal(sim.round.over,false);
  sim.round.over=true;const tick=sim.tick;stepRaidSim(sim,[]);assert.equal(sim.tick,tick);
});
test('raid-sim stays headless: no DOM, Three.js, wall clock or unseeded randomness',()=>{
  const src=readFileSync(new URL('../raid-sim.mjs',import.meta.url),'utf8').replace(/\/\/.*$/gm,'');
  for(const banned of ['document.','window.','localStorage','Date.now','performance.now','Math.random','three.module','requestAnimationFrame'])assert.ok(!src.includes(banned),`raid-sim.mjs must not use ${banned}`);
});
