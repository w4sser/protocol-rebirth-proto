// Golden headless replays (docs/determinism.md, PR 3): recorded raid-sim inputs must reach the same ticks,
// outcome and every state hash. If a change is MEANT to alter the simulation (tuning, AI, level generation),
// regenerate them with `node scripts/make-golden-replays.mjs` and say so in the PR.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runSimReplay,createSimReplay,simHash} from '../raid-sim-replay.mjs';

const golden=name=>JSON.parse(readFileSync(new URL(`./golden/${name}.json`,import.meta.url),'utf8'));
const HINT='if this change is meant to alter the simulation, run: node scripts/make-golden-replays.mjs';

for(const name of ['extract','death','normal']){
  test(`golden replay "${name}" reproduces its raid`,()=>{
    const file=golden(name),t0=performance.now(),r=runSimReplay(file);
    assert.equal(r.reason,file.expect.reason,`${name}: outcome (${HINT})`);
    assert.equal(r.ticks,file.expect.ticks,`${name}: ticks (${HINT})`);
    const first=file.expect.hashes.findIndex(([t,h],i)=>r.hashes[i]?.[1]!==h);
    assert.equal(first,-1,`${name}: state hash diverges at tick ${file.expect.hashes[first]?.[0]} (${HINT})`);
    assert.equal(r.hash,file.expect.hash,`${name}: final state (${HINT})`);
    assert.ok(performance.now()-t0<10000,'faster than real time by far');
  });
}
test('golden outcomes cover a death, an extraction and a raid still running',()=>{
  assert.equal(golden('death').expect.reason,'death');
  assert.equal(golden('extract').expect.reason,'extract');
  assert.equal(golden('normal').expect.over,false);
});
test('same seed + same input file = same hash on every tick, run twice',()=>{
  const file=golden('normal'),a=createSimReplay(file),b=createSimReplay(file);
  for(let i=0;i<900;i++){a.step();b.step();if(i%30===0)assert.equal(simHash(a.sim),simHash(b.sim),`tick ${i}`);}
  assert.equal(simHash(a.sim),simHash(b.sim));
});
test('a different input changes the raid',()=>{
  const file=golden('normal'),edited={...file,inputs:file.inputs.map((ev,i)=>i===3&&ev.action==='move'?{...ev,data:{x:-ev.data.x,z:-ev.data.z}}:ev)};
  assert.notEqual(runSimReplay(edited).hash,file.expect.hash);
});
