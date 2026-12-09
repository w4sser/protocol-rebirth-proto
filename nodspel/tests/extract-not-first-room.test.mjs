// Rule (Robert, 9 Dec 2026): the extract never sits in the first room. Town/archipelago L1 are still
// single-room levels (TODO: give them a second room too).
import test from 'node:test';
import assert from 'node:assert/strict';
import {generateLevel} from '../levels.js';

test('extract is never inside the start room',()=>{
  for(const [area,levels] of [['bunker',[1,2,3]],['town',[2,3]],['archipelago',[2,3]]])for(const n of levels)for(const seed of ['layout','a','b','c','d','e','x9','z42']){
    const L=generateLevel(n,seed,area),r=L.rooms[0];
    const inside=Math.abs(L.exit.x-r.x)<r.w/2&&Math.abs(L.exit.z-r.z)<r.d/2;
    assert.ok(!inside,`${area} L${n} ${seed}: exit ${L.exit.x.toFixed(1)},${L.exit.z.toFixed(1)} in room 0`);
  }
});
