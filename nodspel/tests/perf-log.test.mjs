import test from 'node:test';
import assert from 'node:assert/strict';
import {createPerfLog,watchLoads} from '../perf-log.js';

function memStorage(){const m=new Map();return {getItem:k=>m.has(k)?m.get(k):null,setItem:(k,v)=>m.set(k,String(v)),removeItem:k=>m.delete(k)};}

test('perf log is off by default and records nothing',()=>{
  const log=createPerfLog(memStorage());
  assert.equal(log.enabled,false);
  log.note('load start','a.glb',0);log.frame(100,200,5,1,1,1,0);
  assert.equal(log.spikeCount,0);
});

test('switching on persists per device and spikes carry recent events and shader compiles',()=>{
  const storage=memStorage(),log=createPerfLog(storage);
  log.setEnabled(true);assert.equal(createPerfLog(storage).enabled,true,'remembered on this device');
  log.frame(0,16,10,100,20,2,0);                       // baseline
  log.note('load start','enemies/grunt.glb',900);
  log.note('room',3,100);                              // too old to explain the spike
  log.frame(1000,120,13,104,21,2,3);                   // spike: 3 new shaders, 4 geometries, 1 texture
  log.frame(1016,16,13,104,21,2,3);
  log.frame(1100,5000,13,104,21,2,3);                  // app was backgrounded: ignored
  assert.equal(log.spikeCount,1);
  const report=log.report({version:'v2.31.0'});
  assert.match(report,/version: v2\.31\.0/);
  assert.match(report,/120 ms \| level 2 room 3 \| \+3 shader, \+4 geometry, \+1 texture/);
  assert.match(report,/load start enemies\/grunt\.glb \(100 ms before\)/);
  assert.doesNotMatch(report,/room 3 \(/);
  assert.match(log.lastSavedReport(),/120 ms/,'last report survives a reload');
  log.setEnabled(false);assert.equal(createPerfLog(storage).enabled,false);
});

test('loads through the default manager are noted without dropping the manager behaviour',()=>{
  const log=createPerfLog(memStorage());log.setEnabled(true);
  const calls=[],manager={itemStart:u=>calls.push(['start',u]),itemEnd:u=>calls.push(['end',u]),onStart:null,onLoad:null,onError:null};
  let t=0;watchLoads(manager,log,()=>t);
  manager.itemStart('https://x/assets/env/town/house.glb?v=1');t=50;manager.itemEnd('https://x/assets/env/town/house.glb?v=1');
  assert.deepEqual(calls.map(c=>c[0]),['start','end']);
  log.frame(60,16,0,0,0,1,0);log.frame(70,90,0,0,0,1,0);
  assert.match(log.report(),/load done town\/house\.glb/);
});
