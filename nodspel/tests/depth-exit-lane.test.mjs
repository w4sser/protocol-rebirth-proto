// Robert (10 Dec 2026): an extract never stands in the way of a corridor or doorway.
import test from 'node:test';
import assert from 'node:assert/strict';
import {generateDepthLevel} from '../depth-level.js';
import {exitLaneClearance,EXIT_LANE_CLEAR,EXIT_DOOR_CLEAR,TERMINAL_EXIT_CLEAR} from '../depth-level.js';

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

test('hack terminals and keycards sit at the door they open, never by an extract',()=>{
  for(const seed of ['layout','a','b','c','d','e','x9','z42','q7','m3']){
    const L=generateDepthLevel(seed,{area:'bunker'});
    for(const door of L.doors.filter(d=>d.depth)){
      const area=door.depthAreaFrom,t=L.depthTerminals.find(n=>n.depthArea===area),ex=L.depthExits[area-1];
      assert.ok(t,`${seed} area ${area}: a terminal for the locked door`);
      assert.ok(Math.hypot(t.x-door.x,t.z-door.z)<=7,`${seed} area ${area}: terminal next to its door`);
      assert.ok(Math.hypot(ex.x-door.x,ex.z-door.z)>=EXIT_DOOR_CLEAR-1e-6,`${seed} area ${area}: extract away from the door`);
      for(const e of L.depthExits)assert.ok(Math.hypot(t.x-e.x,t.z-e.z)>=TERMINAL_EXIT_CLEAR-1e-6,`${seed}: terminal ${area} not by an extract`);
    }
    // the last area has no door: no terminal, no keycard
    const last=L.depthExits.length;
    assert.ok(!L.depthTerminals.some(t=>t.depthArea===last),`${seed}: no terminal in the last area`);
    assert.ok(!L.lootBoxes.some(b=>b.item==='keycard'&&b.depthArea===last),`${seed}: no keycard in the last area`);
  }
});
