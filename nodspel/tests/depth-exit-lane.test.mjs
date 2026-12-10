// Robert (10 Dec 2026): an extract never stands in the way of a corridor or doorway.
import test from 'node:test';
import assert from 'node:assert/strict';
import {generateDepthLevel} from '../depth-level.js';
import {exitLaneClearance,EXIT_LANE_CLEAR} from '../depth-level.js';

test('every depth extract stays clear of the lanes between its room\'s openings',()=>{
  let checked=0;
  for(const seed of ['layout','a','b','c','d','e','x9','z42','routes-0','routes-2','q7','m3']){
    const L=generateDepthLevel(seed,{area:'bunker'});
    for(const e of L.depthExits){
      const room=L.rooms.find(r=>r.depthArea===e.depthArea&&Math.abs(e.x-r.x)<=r.w/2&&Math.abs(e.z-r.z)<=r.d/2);
      assert.ok(room,`${seed} area ${e.depthArea}: extract inside a room`);
      const c=exitLaneClearance(L,room,e);
      assert.ok(c>=EXIT_LANE_CLEAR-1e-6,`${seed} area ${e.depthArea}: extract ${c.toFixed(2)} m from a lane (needs ${EXIT_LANE_CLEAR.toFixed(2)})`);
      checked++;
    }
  }
  assert.ok(checked>=30);
});
