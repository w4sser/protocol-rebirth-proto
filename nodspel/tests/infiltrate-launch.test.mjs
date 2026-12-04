// PRB-14: ?mode=infiltrate must load the bunker floor for this raid without clobbering a saved area.
import test from 'node:test';
import assert from 'node:assert/strict';
import {infiltrateRequested,resolveInfiltrateArea} from '../infiltrate-launch.js';

test('?mode=infiltrate forces bunker and does not persist, even with a saved archipelago or a conflicting area param',()=>{
  const a=resolveInfiltrateArea({mode:'infiltrate',storedArea:'archipelago'});
  assert.deepEqual(a,{area:'bunker',persistArea:false,infiltrate:true});
  const b=resolveInfiltrateArea({mode:'infiltrate',areaParam:'archipelago',storedArea:'town'});
  assert.deepEqual(b,{area:'bunker',persistArea:false,infiltrate:true});
  const c=resolveInfiltrateArea({mode:'infiltrate',areaParam:'bunker',storedArea:'archipelago'});
  assert.equal(c.persistArea,false,'even area=bunker on an infiltrate URL must not rewrite nr_area');
});
test('FTUE and intro raids ignore mode=infiltrate and keep the requested area',()=>{
  assert.equal(infiltrateRequested({mode:'infiltrate',ftue:true}),false);
  assert.equal(infiltrateRequested({mode:'infiltrate',intro:true}),false);
  const a=resolveInfiltrateArea({mode:'infiltrate',ftue:true,areaParam:'bunker',storedArea:'archipelago'});
  assert.deepEqual(a,{area:'bunker',persistArea:true,infiltrate:false});
});
test('without the mode, the URL area still wins and is persisted; otherwise the stored area, then bunker',()=>{
  assert.deepEqual(resolveInfiltrateArea({areaParam:'town',storedArea:'archipelago'}),{area:'town',persistArea:true,infiltrate:false});
  assert.deepEqual(resolveInfiltrateArea({storedArea:'archipelago'}),{area:'archipelago',persistArea:false,infiltrate:false});
  assert.deepEqual(resolveInfiltrateArea({}),{area:'bunker',persistArea:false,infiltrate:false});
});
