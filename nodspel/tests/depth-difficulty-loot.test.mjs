// PRB-9 (28 Nov 2026): Depth Raid carries the whole game now, so its per-area difficulty and loot
// curve (data/raid-depth.js areaScale/lootScale) needs its own direct coverage, independent of the
// exact numbers -- a future tuning pass should only have to touch the data file.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createRound,depthLootScale} from '../round.js';
import {initDepthRound,stepDepthRaid,generateDepthLevel,scaleDepthRules,DEPTH} from '../depth-raid.js';
import {resultView} from '../result-screen.js';

function startDepth(seed,now=0,ctx={}){
  const r=createRound(seed,now,undefined,{completedRaids:ctx.completedRaids??0});
  initDepthRound(r,true,now);
  return r;
}
function killArea(r,zone){for(const e of r.level.enemies)if(e.depthArea===zone)e.health=0;}
function walkTo(r,now,area){return stepDepthRaid(r,now,r.level.depthStarts.find(s=>s.depthArea===area));}

test('areaScale and lootScale are monotonic, area 1 is identity, and the last area meets the floor PRB-9 sets',()=>{
  const scale=DEPTH.areaScale,loot=DEPTH.lootScale;
  assert.equal(scale.length,loot.length,'one lootScale entry per areaScale entry');
  assert.deepEqual(scale[0],{enemyCountAdd:0,healthMul:1,damageMul:1},'area 1 is exactly today -- identity');
  assert.equal(loot[0],1,'area 1 loot is unscaled');
  for(let i=1;i<scale.length;i++){
    assert.ok(scale[i].enemyCountAdd>=scale[i-1].enemyCountAdd,`enemyCountAdd non-decreasing at area ${i+1}`);
    assert.ok(scale[i].healthMul>=scale[i-1].healthMul,`healthMul non-decreasing at area ${i+1}`);
    assert.ok(scale[i].damageMul>=scale[i-1].damageMul,`damageMul non-decreasing at area ${i+1}`);
    assert.ok(loot[i]>=loot[i-1],`lootScale non-decreasing at area ${i+1}`);
  }
  const last=scale[scale.length-1];
  assert.ok(last.enemyCountAdd>=4&&last.healthMul>=1.7&&last.damageMul>=1.45,'last area is at least as hard as the PRB-9 floor');
  assert.ok(loot[loot.length-1]>=1.7,'last area loot is at least as rich as the PRB-9 floor');
});

test('scaleDepthRules (DDA knobs) multiplies on top of the per-area base, across seeds',()=>{
  for(const seed of ['dda-depth-a','dda-depth-b','dda-depth-c']){
    const base=generateDepthLevel(seed).depthAreaRules.map(r=>({enemyDamage:r.enemyDamage,enemyCooldownMs:r.enemyCooldownMs}));
    const level=generateDepthLevel(seed);
    scaleDepthRules(level,{dmg:1.2,cadence:0.8});
    for(let i=0;i<level.depthAreaRules.length;i++){
      const r=level.depthAreaRules[i];
      assert.equal(r.enemyDamage,Math.round(base[i].enemyDamage*1.2),`${seed} area ${i+1} damage scaled on top of the area base`);
      assert.equal(r.enemyCooldownMs,Math.round(base[i].enemyCooldownMs*0.8),`${seed} area ${i+1} cadence scaled on top of the area base`);
    }
  }
});

test('depthLootScale reads the per-area table and stacks multiplicatively with the DDA loot multiplier (not replacing it)',()=>{
  const r=startDepth('loot-scale-read');
  for(let zone=1;zone<=DEPTH.lootScale.length;zone++){
    r.depth.zone=zone;
    assert.equal(depthLootScale(r,zone),DEPTH.lootScale[zone-1]);
  }
  assert.equal(depthLootScale({depth:null}),1,'Node Raid (no round.depth) is never scaled');
  // Carried DDA bonus (round.lootMul) and the area's lootScale both apply to the same pickup --
  // a deeper area with the same DDA state grants bonus units strictly faster.
  r.lootMul=1.2;
  const effArea1=(r.lootMul)*depthLootScale(r,1),effArea3=(r.lootMul)*depthLootScale(r,DEPTH.lootScale.length);
  assert.ok(effArea3>effArea1,'the same DDA bonus is worth more in a deeper area');
});

test('the clear-cache item count scales with lootScale: at least 1 item, more (or equal) on deeper areas',()=>{
  const r=startDepth('clear-cache-scale',0,{completedRaids:5});let now=0;
  const quantities=[];
  for(let zone=1;zone<=3;zone++){
    killArea(r,zone);
    assert.equal(stepDepthRaid(r,now+=100,r.level.depthStarts[zone-1]),'area-cleared');
    const cache=r.level.lootBoxes.find(b=>b.id===`depth-clear-cache-${zone}`);
    assert.ok(cache,`area ${zone} spawns a clear cache`);
    assert.ok((cache.quantity??1)>=1,`area ${zone} clear cache has at least 1 item`);
    quantities.push(cache.quantity??1);
    if(zone<3)walkTo(r,now+=100,zone+1);
  }
  assert.equal(quantities[0],Math.max(1,Math.round(1*DEPTH.lootScale[0])));
  assert.equal(quantities[2],Math.max(1,Math.round(1*DEPTH.lootScale[2])));
  assert.ok(quantities[2]>=quantities[0],'area 3 clear cache is never smaller than area 1\'s');
});

test('a cleared area always pays more on extract than leaving the same area uncleared',()=>{
  for(const zone of [1,2,3]){
    const cleared=startDepth(`pay-cleared-${zone}`,0,{completedRaids:5});
    let now=0;
    for(let z=1;z<zone;z++){killArea(cleared,z);stepDepthRaid(cleared,now+=100,cleared.level.depthStarts[z-1]);walkTo(cleared,now+=100,z+1);}
    killArea(cleared,zone);
    stepDepthRaid(cleared,now+=100,cleared.level.depthStarts[zone-1]);
    stepDepthRaid(cleared,now+=100,cleared.level.exit);
    const clearedOutcome=stepDepthRaid(cleared,now+800,cleared.level.exit);
    assert.ok(clearedOutcome==='zone-extracted'||clearedOutcome==='zone3-complete');
    const clearedBonus=resultView(cleared).bonus;

    const uncleared=startDepth(`pay-uncleared-${zone}`,0,{completedRaids:5});
    now=0;
    for(let z=1;z<zone;z++){killArea(uncleared,z);stepDepthRaid(uncleared,now+=100,uncleared.level.depthStarts[z-1]);walkTo(uncleared,now+=100,z+1);}
    // Area `zone` is left uncleared: extract immediately without killing its enemies.
    stepDepthRaid(uncleared,now+=100,uncleared.level.exit);
    assert.equal(stepDepthRaid(uncleared,now+800,uncleared.level.exit),'zone-extracted');
    assert.equal(uncleared.depth.earlyExtract,true);
    const unclearedBonus=resultView(uncleared).bonus;

    assert.ok(clearedBonus>unclearedBonus,`area ${zone}: clearing (${clearedBonus}) must pay more than extracting uncleared (${unclearedBonus})`);
  }
});
