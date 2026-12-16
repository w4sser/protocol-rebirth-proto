// Determinism core (docs/determinism.md, PR 1): seeded gameplay RNG, no wall clock or Math.random in the
// simulation modules, and the same seed + same inputs give the same raid in raid-sim.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {seedState,nextRandom} from '../raid-rng.js';
import {createRound} from '../round.js';
import {createRaidSim,stepRaidSim,emptyInput} from '../raid-sim.mjs';

test('raid RNG: seeded, uniform-ish, independent of Math.random',()=>{
  const a={rngState:seedState('x')},b={rngState:seedState('x')},c={rngState:seedState('y')};
  const ra=Array.from({length:50},()=>nextRandom(a)),rb=Array.from({length:50},()=>nextRandom(b)),rc=Array.from({length:50},()=>nextRandom(c));
  assert.deepEqual(ra,rb);assert.notDeepEqual(ra,rc);
  assert.ok(ra.every(v=>v>=0&&v<1));
  const h={rngState:seedState('hist')},bins=new Array(10).fill(0);for(let i=0;i<10000;i++)bins[Math.floor(nextRandom(h)*10)]++;
  assert.ok(bins.every(n=>n>850&&n<1150),'roughly uniform');
  const saved=Math.random;Math.random=()=>{throw new Error('Math.random in gameplay');};
  try{assert.equal(typeof nextRandom({rngState:1}),'number');}finally{Math.random=saved;}
});
test('every round carries its seeded RNG state',()=>{
  assert.equal(createRound('s1',0).rngState,createRound('s1',0).rngState);
  assert.notEqual(createRound('s1',0).rngState,createRound('s2',0).rngState);
});
// The simulation modules: anything here that read a clock or Math.random would make replays diverge.
const SIM=['round.js','combat.js','weapon.js','encounters.js','levels.js','tools.js','dash.js','stakes.js','depth-raid.js','depth-level.js','physics.mjs','house.js',
  'perks.js','spawn.js','raid.js','stealth.js','bit-distract.js','big-level.js','raid-sim.mjs','dead-air.js','dead-air-level.js','infiltrate-level.js',
  'infiltrate-level2.js','infiltrate-level3.js','start-room.js','enemies.js','infiltrate-kit.js','raid-rng.js','raid-sim-replay.mjs'];
// perks.js hitstop(round,ms,wall=Date.now()) keeps a default for old callers/tests; game.mjs always passes raidWall().
const ALLOW=[/export function hitstop\(round,ms,wall=Date\.now\(\)\)/];
test('simulation modules never read Math.random, Date.now or performance.now',()=>{
  for(const f of SIM){
    const src=readFileSync(new URL(`../${f}`,import.meta.url),'utf8').split('\n');
    src.forEach((line,i)=>{
      const code=line.replace(/\/\/.*$/,'');
      if(/Math\.random\(|Date\.now\(|performance\.now\(/.test(code)&&!ALLOW.some(r=>r.test(code)))assert.fail(`${f}:${i+1} reads a clock or Math.random: ${line.trim().slice(0,120)}`);
    });
  }
});
test('raid-sim: same seed + same inputs = same raid, including weapon spread',()=>{
  const run=()=>{
    const sim=createRaidSim({seed:'det-core',players:[{id:'p1',name:'A'}]});
    const trace=[];
    for(let t=0;t<240;t++){
      const input=emptyInput();input.move={x:Math.sin(t/20),z:Math.cos(t/31)};input.aim={x:1,z:0};input.tap=t%7===0; // taps always roll spread (RULES.shooting.tapMinSpreadDegrees)
      stepRaidSim(sim,[input]);
      if(t%30===0){const p=sim.players[0];trace.push(JSON.stringify([p.position,p.own.health,sim.round.rngState,sim.round.level.enemies.map(e=>[e.x,e.z,e.health])]));}
    }
    trace.push(sim.round.rngState);return trace;
  };
  const a=run(),b=run();
  assert.deepEqual(a,b);
  assert.notEqual(a.at(-1),createRaidSim({seed:'det-core'}).round.rngState,'shots consumed the seeded RNG');
});
