import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as THREE from '../vendor/three.module.js';
import {CARD_TREE_DATA} from '../archipelago-card-trees-data.mjs';
import {cardTreesMode,planCardTrees,createCardTrees,CARD_TREE_IDS} from '../archipelago-card-trees.mjs';

const b=s=>Uint8Array.from(Buffer.from(s,'base64'));

test('card pines are the default Archipelago trees; ?trees=painted (and the blob-test flags) switch them off, ?trees=cards shows both',()=>{
  assert.equal(cardTreesMode(''),'cards-only');
  assert.equal(cardTreesMode('?x=1'),'cards-only');
  assert.equal(cardTreesMode('?trees=cards-only'),'cards-only');
  assert.equal(cardTreesMode('?trees=cards'),'cards');
  assert.equal(cardTreesMode('?trees=painted'),null);
  assert.equal(cardTreesMode('?trees=test'),null);
  assert.equal(cardTreesMode('?trees=lineup'),null);
});

test('the card pine module is only downloaded for Archipelago (game.mjs), never statically imported by world.js',()=>{
  const world=readFileSync(new URL('../world.js',import.meta.url),'utf8'),game=readFileSync(new URL('../game.mjs',import.meta.url),'utf8');
  assert.ok(!/^import[^\n]*archipelago-card-trees/m.test(world),'no static import in world.js');
  assert.ok(!/import\(['"]\.\/archipelago-card-trees/.test(world),'no dynamic import in world.js either');
  assert.match(game,/AREA_SEL==='archipelago'&&!\['painted','test','lineup'\]\.includes\(new URLSearchParams\(location\.search\)\.get\('trees'\)\)\)\{try\{CARD_TREES=await import\('\.\/archipelago-card-trees\.mjs/);
  assert.match(game,/buildWorld\(round\.level,scene,\{[^}]*cardTrees:CARD_TREES/);
});

test('baked card trees: a pine and a birch, a few hundred triangles, valid quads and spherized unit normals',()=>{
  assert.deepEqual(CARD_TREE_IDS,['card-pine','card-birch']);
  for(const t of CARD_TREE_DATA){
    assert.ok(t.wood.tris+t.leaf.tris<=800,t.id+' total tris '+(t.wood.tris+t.leaf.tris));
    assert.ok(t.leaf.quads>=(t.kind==='pine'?24:60)&&t.leaf.quads<=200,t.id+' quads '+t.leaf.quads);
    assert.equal(t.leaf.verts,t.leaf.quads*4);assert.equal(t.leaf.tris,t.leaf.quads*2);
    const nrm=new Int8Array(b(t.leaf.nrm).buffer),uv=b(t.leaf.uv),wind=b(t.leaf.wind),idx=new Uint16Array(b(t.leaf.idx).buffer);
    assert.equal(nrm.length,t.leaf.verts*3);assert.equal(uv.length,t.leaf.verts*2);assert.equal(wind.length,t.leaf.verts);
    let up=0;
    for(let i=0;i<t.leaf.verts;i++){
      const l=Math.hypot(nrm[i*3],nrm[i*3+1],nrm[i*3+2])/127;assert.ok(Math.abs(l-1)<.05,'unit normal '+l);
      if(nrm[i*3+1]>0)up++;
    }
    assert.ok(up/t.leaf.verts>.6,'crown normals lean outward and up, like a lit dome');
    for(const u of uv)assert.ok(u<=254);
    for(const i of idx)assert.ok(i<t.leaf.verts);
  }
});

test('plan: a card pine beside every painted tree (cards) or on it (cards-only); birches are saved for another biome',()=>{
  const painted=[{position:{x:3,z:4},userData:{pineVariant:'scots-pine'}},{position:{x:-8,z:2},userData:{pineVariant:'spruce'}}];
  const a=planCardTrees(painted,{mode:'cards'}),c=planCardTrees(painted,{mode:'cards-only'});
  assert.deepEqual(a.map(s=>s.variant),['card-pine','card-pine']);
  assert.deepEqual(c.map(s=>s.variant),['card-pine','card-pine']);
  assert.ok(Math.hypot(a[0].x-3,a[0].z-4)>1.5);
  assert.equal(c[0].x,3);assert.equal(c[0].z,4);
  assert.deepEqual(planCardTrees(painted,{mode:'cards'}).map(s=>[s.x,s.z]),a.map(s=>[s.x,s.z]),'deterministic');
});

test('mobile-cheap: wood + foliage InstancedMesh per species, alpha TEST not blend, wind and back-light wired into the shader',()=>{
  const api=createCardTrees(),group=new THREE.Group();
  const hs=[0,1,2,3].map(i=>api.handle({x:i*3,z:0,treeSeed:i+1,variant:i%2?'card-birch':'card-pine'}));
  const {meshes}=api.commit(hs,group);
  assert.equal(meshes.length,4);assert.equal(api.stats().drawCalls,4);assert.equal(api.stats().instances,4);
  for(const m of meshes){assert.ok(m.isInstancedMesh);assert.equal(m.count,2);assert.ok(m.geometry.attributes.aFade);}
  const leaf=meshes.filter(m=>m.name.endsWith('-leaf'));
  for(const m of leaf){
    assert.equal(m.material.transparent,false);assert.ok(m.material.alphaTest>=.3&&m.material.alphaTest<=.6);
    assert.equal(m.material.side,THREE.DoubleSide);assert.ok(m.geometry.attributes.normal&&m.geometry.attributes.aWind);
    const sh={uniforms:{},vertexShader:'#include <common>\n#include <begin_vertex>',fragmentShader:'#include <common>\n#include <clipping_planes_fragment>\n#include <normal_fragment_begin>\n#include <opaque_fragment>'};
    m.material.onBeforeCompile(sh);
    assert.ok(sh.uniforms.uTime);assert.match(sh.vertexShader,/uTime/);assert.match(sh.vertexShader,/aWind/);
    assert.match(sh.fragmentShader,/normal=normalize\(vNormal\)/,'spherized normals are not flipped on the back face');
    assert.match(sh.fragmentShader,/directionalLights\[0\]/,'back-light term');assert.match(sh.fragmentShader,/discard/,'dither fade');
  }
  const low=createCardTrees({low:true}),g2=new THREE.Group();
  for(const m of low.commit([low.handle({x:0,z:0,treeSeed:3,variant:'card-pine'})],g2).meshes)assert.equal(m.castShadow,false);
});

test('camera occlusion fades the card tree in front of the player on both its meshes, then restores it',()=>{
  const api=createCardTrees(),group=new THREE.Group();
  const near=api.handle({x:0,z:0,treeSeed:3,variant:'card-pine'}),far=api.handle({x:30,z:30,treeSeed:4,variant:'card-pine'});
  const {meshes}=api.commit([near,far],group);
  const ray=new THREE.Ray(new THREE.Vector3(-3,0,-3),new THREE.Vector3(17,23,17).normalize());
  const hit=new Set();api.collect(ray,60,hit);
  assert.ok(hit.has(near));assert.ok(!hit.has(far));
  for(let i=0;i<40;i++)api.fadeStep(hit,.1);
  assert.ok(near.userData.pineOpacity<.23);assert.equal(far.userData.pineOpacity,1);
  for(const m of meshes)assert.ok(m.geometry.attributes.aFade.array[0]<.23&&m.geometry.attributes.aFade.array[1]===1,m.name);
  for(let i=0;i<80;i++)api.fadeStep(new Set(),.1);
  assert.equal(near.userData.pineOpacity,1);
});
