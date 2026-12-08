// PRB-16 ?look=toon: opt-in only, INFILTRATE only, default pipeline untouched.
import test from 'node:test';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import * as THREE from '../vendor/three.module.js';
import {postPassPlan,BLOOM_LAYER} from '../postfx.js';
import {lookModeFrom,TOON_TIERS,toonTierFor,createToonGlow,tagEmissives,MAX_GLOWS} from '../toon-look.js';

test('lookModeFrom: toon only with ?look=toon on an INFILTRATE raid',()=>{
  assert.equal(lookModeFrom('?mode=infiltrate&look=toon',true),'toon');
  assert.equal(lookModeFrom('?look=toon',true),'toon');
  assert.equal(lookModeFrom('?look=toon',false),'default','non-INFILTRATE raids ignore the flag');
  assert.equal(lookModeFrom('?mode=infiltrate',true),'default');
  assert.equal(lookModeFrom('?look=other',true),'default');
  assert.equal(lookModeFrom('',true),'default');
  assert.equal(lookModeFrom(undefined,true),'default');
});

test('default pass chain is unchanged; toon only adds its own passes',()=>{
  // These are the exact pre-toon chains for High / Medium (Low renders directly, no composer).
  assert.deepEqual(postPassPlan({bloomTier:'full',gradeOn:true}),['render','bloom-combine','grade','output']);
  assert.deepEqual(postPassPlan({bloomTier:'cheap',gradeOn:false}),['render','bloom-combine','output']);
  assert.deepEqual(postPassPlan({}),['render','bloom-combine','grade','output']);
  assert.deepEqual(postPassPlan({bloomTier:'off',gradeOn:false}),['render','output']);
  assert.deepEqual(postPassPlan({bloomTier:'full',gradeOn:true,toon:true,finish:true}),['render','toon','bloom-combine','grade','toon-finish','output']);
  assert.deepEqual(postPassPlan({bloomTier:'off',gradeOn:false,toon:true,finish:false}),['render','toon','output'],'Low = cel+ink only');
});

test('quality tiers map to cheaper toon tiers; Low has no finish/noise',()=>{
  assert.equal(toonTierFor('high'),'full');assert.equal(toonTierFor('medium'),'cheap');assert.equal(toonTierFor('low'),'lite');
  assert.ok(TOON_TIERS.full.noise>0&&TOON_TIERS.full.finish);
  assert.equal(TOON_TIERS.cheap.noise,0);assert.equal(TOON_TIERS.lite.finish,false);assert.equal(TOON_TIERS.lite.scan,0);
});

test('game.mjs gates every toon hook behind the TOON flag and leaves the default build call intact',()=>{
  const g=readFileSync(new URL('../game.mjs',import.meta.url),'utf8');
  assert.match(g,/const TOON=lookModeFrom\(location\.search,INFILTRATE\)==='toon'/);
  assert.match(g,/return q==='low'\?null:createPostFX\(\{renderer,scene,camera,width:viewWidth,height:viewHeight,area:AREA_SEL,bloomTier:bloomTierFor\(q\),gradeOn:moodOn\}\);/,'default path is the original createPostFX call');
  assert.match(g,/function buildPostFX\(q\)\{\s*if\(TOON\)/);
  assert.match(g,/toonGlow=TOON\?createToonGlow\(scene\):null/);
  assert.match(g,/if\(TOON\)\{tagEmissives\(scene,tagBloom\)/);
  assert.match(g,/const toonTag=o=>TOON\?tagBloom\(o\):o/);
  // No other toon entry point: the toon passes are only built inside the TOON branch.
  assert.equal((g.match(/createToonPasses\(/g)||[]).length,1);
});

test('glow pool is capped, recycles the oldest, fades out and retires',()=>{
  const scene=new THREE.Scene(),glow=createToonGlow(scene);
  assert.equal(glow.pool.length,MAX_GLOWS);assert.equal(scene.children.length,MAX_GLOWS);
  for(let i=0;i<MAX_GLOWS+5;i++)glow.flash(i,0,'#fff',2,100,1000+i);
  assert.equal(glow.activeCount(),MAX_GLOWS,'never more than the cap');
  assert.equal(scene.children.length,MAX_GLOWS,'no new meshes are allocated past the cap');
  glow.update(1013);assert.ok(glow.pool.every(p=>!p.m.visible||p.m.material.opacity<=p.peak));
  glow.update(2000);assert.equal(glow.activeCount(),0,'all retired after their lifetime');
  glow.flash(0,0,'#fff',2,100,3000);glow.frozen=true;glow.update(9999);assert.equal(glow.activeCount(),1,'frozen capture hook keeps it');
  glow.dispose();
});

test('tagEmissives tags lit emissive meshes only, once',()=>{
  const scene=new THREE.Scene(),lit=new THREE.Mesh(new THREE.BoxGeometry(1,1,1),new THREE.MeshStandardMaterial({emissive:'#75cfcc',emissiveIntensity:1.5}));
  const dim=new THREE.Mesh(new THREE.BoxGeometry(1,1,1),new THREE.MeshStandardMaterial({emissive:'#222222',emissiveIntensity:.2}));
  const plain=new THREE.Mesh(new THREE.BoxGeometry(1,1,1),new THREE.MeshStandardMaterial());
  scene.add(lit,dim,plain);
  const tagged=[];tagEmissives(scene,n=>{tagged.push(n);n.layers.enable(BLOOM_LAYER);});
  assert.deepEqual(tagged,[lit]);
  tagEmissives(scene,n=>tagged.push(n));assert.equal(tagged.length,1,'already-tagged meshes are skipped');
});
