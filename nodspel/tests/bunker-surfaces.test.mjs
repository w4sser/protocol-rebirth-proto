// Bunker surface themes (?surf=, art direction Dec 2026): opt-in, render-only, textures present on disk.
import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync,statSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {SURFACE_THEMES,SURFACE_LIGHT,surfaceThemeFrom,surfaceFloorMesh,isExteriorWall} from '../bunker-surfaces.js';

const dir=fileURLToPath(new URL('../../assets/env/bunker/surfaces/',import.meta.url));

test('surface theme is opt-in and only accepts known themes',()=>{
  assert.equal(surfaceThemeFrom(''),null);
  assert.equal(surfaceThemeFrom('?surf=nope'),null);
  for(const t of ['bergrummet','fortet','hangaren'])assert.equal(surfaceThemeFrom('?surf='+t),t);
});

test('every theme texture exists, is a small JPG, and every theme has a light rig',()=>{
  for(const [name,t] of Object.entries(SURFACE_THEMES)){
    assert.ok(SURFACE_LIGHT[name],name+' light rig');
    for(const key of ['floor','corridor','wall','rock']){
      const f=dir+t[key]+'.jpg';assert.ok(existsSync(f),f);
      assert.ok(statSync(f).size<160*1024,f+' stays mobile-sized');
    }
  }
});

test('floor mesh uses world-space UVs so tiles line up across rooms (1 tile = 2 m)',()=>{
  const m=surfaceFloorMesh([{x:1,z:1,w:2,d:2},{x:3,z:1,w:2,d:2}],null);
  const uv=m.geometry.getAttribute('uv'),pos=m.geometry.getAttribute('position');
  for(let i=0;i<uv.count;i++){assert.equal(uv.getX(i),pos.getX(i)/2);assert.equal(uv.getY(i),-pos.getZ(i)/2);}
});

test('a wall is exterior only when floor touches exactly one side',()=>{
  const floors=[{x:0,z:0,w:10,d:10}];
  assert.equal(isExteriorWall({x:0,z:-5.15,w:10,d:.3,h:1},floors),true);
  assert.equal(isExteriorWall({x:0,z:0,w:6,d:.3,h:1},floors),false);
});

test('rock walls are irregular but never reach into the room past the collision face (+4 cm)',async()=>{
  const {rockWallGeometry}=await import('../bunker-surfaces.js');
  const floors=[{x:0,z:0,w:10,d:10}],wall={x:0,z:-5.15,w:10,d:.3,h:1};
  const g=rockWallGeometry([wall],floors),P=g.getAttribute('position');
  const face=-5.15+.15;let maxIn=-Infinity,ys=new Set();
  for(let i=0;i<P.count;i++){maxIn=Math.max(maxIn,P.getZ(i)-face);ys.add(P.getY(i).toFixed(2));}
  assert.ok(maxIn<=.0401,'rock face stays behind collision + 4 cm, got '+maxIn);
  assert.ok(ys.size>20,'heights vary along the wall');
});
