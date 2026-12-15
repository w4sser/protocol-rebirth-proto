import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as THREE from '../vendor/three.module.js';
import {TREE_DATA} from '../archipelago-generated-trees-data.mjs';
import {generatedTreesMode,planGeneratedTrees,createGeneratedTrees,pickVariant} from '../archipelago-generated-trees.mjs';
import {planPaintedTrees} from '../archipelago-painted-trees.mjs';
import {propInPassage} from '../archipelago.js';

const level={floors:[{x:0,z:0,w:25,d:21},{x:40,z:0,w:25,d:21}]};
const spots=[];for(const ox of [0,40])for(let x=-11;x<=11;x+=1.5)for(let z=-9;z<=9;z+=1.5)spots.push({x:x+ox,z});
const plan=()=>planGeneratedTrees(level,planPaintedTrees(level,spots),spots);

test('?trees= only switches on for test or lineup, so default gameplay is untouched',()=>{
  assert.equal(generatedTreesMode(''),null);
  assert.equal(generatedTreesMode('?trees=off'),null);
  assert.equal(generatedTreesMode('?trees=test'),'test');
  assert.equal(generatedTreesMode('?x=1&trees=lineup'),'lineup');
});

test('world.js imports the generated trees lazily, never on the default path',()=>{
  const src=readFileSync(new URL('../world.js',import.meta.url),'utf8');
  assert.ok(!/^import[^\n]*archipelago-generated-trees/m.test(src),'no static import');
  assert.match(src,/GEN_TREES=typeof location!=='undefined'&&\['test','lineup'\]/);
});

test('baked data: ten variants, low poly, valid indices, finite colours',()=>{
  assert.equal(TREE_DATA.length,10);
  let total=0;
  for(const t of TREE_DATA){
    assert.ok(t.tris>=60&&t.tris<=600,t.id+' tris '+t.tris);
    total+=t.tris;
    const bytes=s=>Uint8Array.from(Buffer.from(s,'base64'));
    const pos=new Int16Array(bytes(t.pos).buffer),idx=new Uint16Array(bytes(t.idx).buffer),col=bytes(t.col);
    assert.equal(pos.length,t.verts*3);assert.equal(col.length,t.verts*3);assert.equal(idx.length,t.tris*3);
    for(const i of idx)assert.ok(i<t.verts);
    assert.ok(t.height>.9&&t.height<7,t.id+' height');
  }
  assert.ok(total<=3000,'total tris '+total);
});

test('plan keeps the painted forest positions, adds variety and a few bushes, deterministic',()=>{
  const painted=planPaintedTrees(level,spots),a=plan();
  assert.deepEqual(plan(),a);
  for(const p of painted)assert.ok(a.some(q=>q.x===p.x&&q.z===p.z),'kept spot');
  assert.ok(a.length>=painted.length&&a.length<=painted.length+4);
  const kinds=new Set(a.map(s=>s.variant));
  assert.ok(kinds.size>=4,'variety '+[...kinds]);
  for(const s of a)assert.ok(TREE_DATA.some(t=>t.id===s.variant));
  assert.ok(['spruce-a','spruce-b','burnt-spruce'].includes(pickVariant({x:1,z:2,species:'spruce',treeSeed:4})));
});

test('commit makes one InstancedMesh per variant (max ten draw calls) and handles are valid props',()=>{
  const api=createGeneratedTrees({low:false});
  const group=new THREE.Group(),handles=plan().map(s=>api.handle(s));
  for(const h of handles){assert.equal(h.name,'arch-gen-tree');const bb=new THREE.Box3().setFromObject(h);assert.ok(!bb.isEmpty()&&Number.isFinite(bb.min.x),'footprint for propInPassage');propInPassage(h,[]);}
  const {meshes}=api.commit(handles,group);
  assert.ok(meshes.length>=1&&meshes.length<=10);
  assert.equal(group.children.filter(o=>o.isInstancedMesh).length,meshes.length);
  assert.equal(meshes.reduce((n,m)=>n+m.count,0),handles.length);
  const st=api.stats();assert.equal(st.drawCalls,meshes.length);assert.equal(st.instances,handles.length);
  for(const m of meshes)assert.ok(m.geometry.attributes.aFade&&m.geometry.attributes.color);
  const low=createGeneratedTrees({low:true}),g2=new THREE.Group();
  for(const m of low.commit(plan().map(s=>low.handle(s)),g2).meshes)assert.equal(m.castShadow,false,'no shadows on LOW');
});

test('lineup row runs along screen-right and holds every variant once',()=>{
  const api=createGeneratedTrees(),row=api.lineupSpots({x:5,z:7});
  assert.deepEqual(row.map(r=>r.variant),api.variantIds());
  for(const r of row){assert.ok(Math.abs((r.x-5)+(r.z-7))<1e-9,'on the (1,-1) line');}
  assert.ok(Math.hypot(row[1].x-row[0].x,row[1].z-row[0].z)>2);
});

test('camera occlusion: a ray through a crown fades that tree only, then it recovers',()=>{
  const api=createGeneratedTrees(),group=new THREE.Group();
  const near=api.handle({x:0,z:0,treeSeed:3,variant:'pine-a'}),far=api.handle({x:30,z:30,treeSeed:4,variant:'pine-a'});
  api.commit([near,far],group);
  const ray=new THREE.Ray(new THREE.Vector3(-3,0,-3),new THREE.Vector3(17,23,17).normalize());
  const hit=new Set();api.collect(ray,60,hit);
  assert.ok(hit.has(near),'ray through the crown hits');assert.ok(!hit.has(far));
  for(let i=0;i<40;i++)api.fadeStep(hit,.1);
  assert.ok(near.userData.pineOpacity<=.23&&near.userData.pineOpacity>=.21,'faded to the .22 floor');
  assert.equal(far.userData.pineOpacity,1);
  for(let i=0;i<80;i++)api.fadeStep(new Set(),.1);
  assert.equal(near.userData.pineOpacity,1);
  const fade=api.meshes[0].geometry.attributes.aFade;assert.equal(fade.array[0],1);
});
