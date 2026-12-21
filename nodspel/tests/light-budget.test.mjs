// Light budget (world.js, perf 2.29.1): only the lit point lights that can reach the screen are shaded,
// through a fixed-size pool, so the shader light count is small and never changes during a raid.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createRound} from '../round.js?v=2.52.0';
import {qualitySettings} from '../art.js?v=2.52.0';

const visiblePointLights=root=>{const out=[];root.traverse(o=>{if(!o.isPointLight)return;for(let p=o;p;p=p.parent)if(!p.visible)return;out.push(o);});return out;};

test('a level with more lamps than the budget shades a fixed pool instead of every lamp',async()=>{
  const THREE=await import('../vendor/three.module.js');
  const {buildWorld}=await import('../world.js?v=2.52.0');
  const round=createRound('light-budget',0),budget=3;
  const scene=new THREE.Scene(),world=buildWorld(round.level,scene,{quality:'high',lightBudget:budget});
  try{
    const stats=world.lightBudgetStats;
    assert.ok(stats.sources>budget,`the level should have more lamps (${stats.sources}) than the budget (${budget})`);
    assert.equal(visiblePointLights(scene).length,budget,'the shaded light count is the pool size');
    const lamps=[];scene.traverse(o=>{if(o.isPointLight&&o.name!=='budget-light'&&o.intensity>0)lamps.push(o);});
    assert.ok(lamps.length>=1);
    // Standing at a lit lamp: a pool light sits exactly there with the lamp's colour, range and intensity.
    const lamp=lamps[0],at=lamp.getWorldPosition(new THREE.Vector3());
    world.animate(0,{x:at.x,z:at.z},round);
    const pool=visiblePointLights(scene),twin=pool.find(p=>p.getWorldPosition(new THREE.Vector3()).distanceTo(at)<1e-6);
    assert.ok(twin,'the nearest lamp is represented');
    assert.equal(twin.intensity,lamp.intensity);assert.equal(twin.distance,lamp.distance);assert.equal(twin.color.getHex(),lamp.color.getHex());
    assert.equal(visiblePointLights(scene).length,budget,'moving never changes the light count');
    // Far from everything: nothing can reach the screen, so the whole pool is dark.
    world.animate(1,{x:at.x+500,z:at.z+500},round);
    assert.equal(visiblePointLights(scene).reduce((n,p)=>n+p.intensity,0),0);
    assert.equal(stats.dropped,0,'no lit lamp near the player was left out');
  }finally{world.dispose();}
});
test('the budget is a per-quality setting and low never shades more lights than high',()=>{
  const low=qualitySettings('low').lightBudget,high=qualitySettings('high').lightBudget;
  assert.ok(Number.isInteger(low)&&low>=3,'enough for both lamps of an area plus one active door, terminal or beam');
  assert.ok(high>=low);
});
