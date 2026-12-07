// PRB-14: ?mode=infiltrate must load the bunker floor for this raid without clobbering a saved area.
import test from 'node:test';
import assert from 'node:assert/strict';
import {infiltrateRequested,resolveInfiltrateArea,decodeSearch,infilLevelFromSearch,infilStyleFromSearch} from '../infiltrate-launch.js';

test('?mode=infiltrate forces bunker and does not persist, even with a saved archipelago or a conflicting area param',()=>{
  const a=resolveInfiltrateArea({mode:'infiltrate',storedArea:'archipelago'});
  assert.deepEqual(a,{area:'bunker',persistArea:false,infiltrate:true});
  const b=resolveInfiltrateArea({mode:'infiltrate',areaParam:'archipelago',storedArea:'town'});
  assert.deepEqual(b,{area:'bunker',persistArea:false,infiltrate:true});
  const c=resolveInfiltrateArea({mode:'infiltrate',areaParam:'bunker',storedArea:'archipelago'});
  assert.equal(c.persistArea,false,'even area=bunker on an infiltrate URL must not rewrite nr_area');
});
test('?mode=infiltrate on the raid URL always wins, including over ?ftue=1 / ?intro=1',()=>{
  assert.equal(infiltrateRequested({mode:'infiltrate',ftue:true}),true);
  assert.equal(infiltrateRequested({mode:'infiltrate',intro:true}),true);
  const a=resolveInfiltrateArea({mode:'infiltrate',ftue:true,areaParam:'bunker',storedArea:'archipelago'});
  assert.deepEqual(a,{area:'bunker',persistArea:false,infiltrate:true});
});
test('without the mode, the URL area still wins and is persisted; otherwise the stored area, then bunker',()=>{
  assert.deepEqual(resolveInfiltrateArea({areaParam:'town',storedArea:'archipelago'}),{area:'town',persistArea:true,infiltrate:false});
  assert.deepEqual(resolveInfiltrateArea({storedArea:'archipelago'}),{area:'archipelago',persistArea:false,infiltrate:false});
  assert.deepEqual(resolveInfiltrateArea({}),{area:'bunker',persistArea:false,infiltrate:false});
});
test('decodeSearch repairs Slack/HTML &amp; (and numeric entities) so level and style still parse',()=>{
  const has=n=>n===1||n===2||n===3;
  for(const q of [
    '?mode=infiltrate&level=2&style=combat',
    '?mode=infiltrate&amp;level=2&amp;style=combat',
    'mode=infiltrate&amp;level=3',
    '?mode=infiltrate&#38;level=2&#x26;style=combat',
    '?mode=infiltrate&amp;amp;level=2',
  ]){
    const p=decodeSearch(q);
    assert.equal(p.get('mode'),'infiltrate',q);
    assert.ok(p.get('level'),'level missing in '+q);
    assert.equal(p.get('amp;level'),null,q);
  }
  assert.equal(infilLevelFromSearch('?mode=infiltrate&amp;level=2',has),2);
  assert.equal(infilLevelFromSearch('?mode=infiltrate&amp;level=3&amp;style=combat',has),3);
  assert.equal(infilStyleFromSearch('?mode=infiltrate&amp;level=3&amp;style=combat',3),'combat');
  assert.equal(infilLevelFromSearch('?mode=infiltrate',has),1);
  assert.equal(infilLevelFromSearch('?level=9',has),1);
  assert.equal(infilStyleFromSearch('?level=2&style=combat',2),'combat');
  assert.equal(infilStyleFromSearch('?level=1&style=combat',1),'active');
});
