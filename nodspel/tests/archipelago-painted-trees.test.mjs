import test from 'node:test';
import assert from 'node:assert/strict';
import {planPaintedTrees,paintedArchipelagoTree} from '../archipelago-painted-trees.mjs';

const level={floors:[{x:0,z:0,w:25,d:21}]};
const spots=[];for(let x=-11;x<=11;x+=1.5)for(let z=-9;z<=9;z+=1.5)spots.push({x,z});

test('painted trees stand in spaced clusters at the island edge, leaving the middle open',()=>{
  const trees=planPaintedTrees(level,spots);
  assert.ok(trees.length>=3&&trees.length<=9,`count ${trees.length}`);
  for(const t of trees)assert.ok(Math.hypot(t.x/12.5,t.z/10.5)>.58,'edge ring only');
  for(const a of trees)for(const b of trees)if(a!==b)assert.ok(Math.hypot(a.x-b.x,a.z-b.z)>2.1);
  assert.deepEqual(planPaintedTrees(level,spots),trees,'deterministic');
});

test('every tree part has a real material, also for negative seeds, and works with the pine fade',()=>{
  for(const species of ['pine','spruce'])for(const treeSeed of [-7,-1,0,5,123])for(const low of [false,true]){
    const g=paintedArchipelagoTree({x:-3,z:-4,treeSeed,species},{low});
    assert.equal(g.name,'arch-v2-coastal-pine');
    assert.ok(g.pineMeshes.length>=4);
    for(const m of g.pineMeshes){assert.equal(m.material.type,'MeshStandardMaterial');assert.equal(m.pineOpaqueMaterial,m.material);}
  }
});

test('painted shrubs: one instanced mesh per colour, nothing for an empty list',async()=>{
  const {buildPaintedShrubs}=await import('../archipelago-painted-trees.mjs');
  assert.equal(buildPaintedShrubs([]).children.length,0);
  const g=buildPaintedShrubs([{x:1,z:2,h:.7},{x:-3,z:-1,h:.6},{x:4,z:-5,h:.8}]);
  assert.ok(g.children.length>=1&&g.children.length<=3);
  assert.equal(g.children.reduce((n,m)=>n+m.count,0),9);
});
