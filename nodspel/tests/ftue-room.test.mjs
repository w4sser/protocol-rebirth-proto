import test from 'node:test';
import assert from 'node:assert/strict';
import {createRound,initEquip,takeDamage,tickRound,activateNode,enterExit,collectLoot} from '../round.js?v=2.28.111';
import {FTUE,ftueAssist,initFtueRound} from '../ftue.js?v=2.28.111';
import {applyIntroEncounter} from '../progression-goal.js?v=2.28.111';
import {createWeapon,fireAimedWeapon,stepWeapon} from '../weapon.js?v=2.28.111';
import {traceTargets} from '../physics.mjs?v=2.28.111';
const seeds=['ftue','alpha','beta','gamma','delta','one','two','three','four','five'];
const goal={parts:[{id:'scrap_alloy',kind:'item',need:2,secured:0}]};
function setup(seed='ftue',attempts=0,intro=true){
  const r=createRound(seed,0);
  if(intro)applyIntroEncounter(r.level,goal);
  initFtueRound(r,{ftue:true},{getItem:()=>JSON.stringify({attempts})});
  initEquip(r,{weapon:'basic_carbine',gear:[]});
  return r;
}
const solids=r=>[...r.level.walls,...r.level.boxes,...r.level.nodes.map(n=>({x:n.x,z:n.z,w:1.4,d:1.4}))];
const inside=(room,p,m=0)=>Math.abs(p.x-room.x)<=room.w/2-m&&Math.abs(p.z-room.z)<=room.d/2-m;
// Just inside the fight room's entrance, where the player first sees the guard.
const entrance=room=>({x:room.x+room.incoming.x*(room.w/2-1.2),z:room.z+room.incoming.z*(room.d/2-1.2)});
function killGuard(r){
  const e=r.level.enemies[0],w=createWeapon(),p=entrance(r.level.rooms[1]);
  assert.ok(fireAimedWeapon(w,r,p,{x:e.x-p.x,z:e.z-p.z},100,solids(r)));
  stepWeapon(w,r,300,.4,solids(r));
  return e;
}
// Graff playtest (Dec 2026): one lesson per room -- run, shoot, pick up, then extract elsewhere.
test('the FTUE strings three rooms: an empty start room, one guard, then the node and exit',()=>{
  for(const seed of seeds)for(const intro of [false,true]){
    const r=setup(seed,0,intro),L=r.level,[first,fight,last]=L.rooms;
    assert.equal(L.rooms.length,3,seed);
    assert.ok(inside(first,L.start,.5),'player starts in room 1');
    assert.equal(L.enemies.length,1);
    assert.ok(L.enemies.every(e=>!inside(first,e)&&inside(fight,e,.5)&&e.active&&!e.aggro),'the only enemy waits in room 2');
    assert.ok(!inside(first,L.exit)&&inside(last,L.exit,.5),'no exit in the start room');
    assert.ok(L.nodes.length===1&&inside(last,L.nodes[0],.5));
    assert.ok(L.lootBoxes.every(b=>!inside(first,b)),'room 1 is only for running');
    assert.equal(L.boxes.length,0);
    assert.equal(L.barrels.length,0);
    assert.equal(L.encounters.length,0);
    assert.equal(L.spawners.length,0);
    assert.equal(L.hazards.length,0);
    const p=entrance(fight),e=L.enemies[0];
    assert.ok(Math.hypot(e.x-p.x,e.z-p.z)>e.ftueNoticeRadius,'the guard does not notice the player at the door');
    assert.notEqual(traceTargets(p,e,solids(r),[])?.kind,'wall','clear shot from the doorway');
  }
});
test('an ordinary Basic Carbine shot kills the guard, which drops the alloy to pick up',()=>{
  for(const seed of seeds){
    const r=setup(seed),e=killGuard(r);
    assert.equal(e.health,0,seed);
    assert.equal(r.enemiesDefeated,1);
    const drop=r.level.lootBoxes.find(b=>b.id==='drop-ftue-solo');
    assert.ok(drop,'kill leaves loot');
    assert.deepEqual([drop.item,drop.quantity,drop.x,drop.z],['scrap_alloy',2,e.x,e.z]);
    for(let i=0;i<2;i++)collectLoot(r,{x:drop.x,z:drop.z},400+i*10);
    assert.equal(r.bag.scrap_alloy,2);
    killGuard(r);
    assert.equal(r.level.lootBoxes.filter(b=>b.id==='drop-ftue-solo').length,1,'one drop only');
  }
});
test('run, shoot, pick up, then the node opens the exit in the last room',()=>{
  const r=setup('supplies');
  killGuard(r);
  for(const box of r.level.lootBoxes){
    const units=box.quantity??1;
    for(let i=0;i<units;i++)collectLoot(r,{x:box.x,z:box.z},400+i*10);
  }
  assert.ok(r.bag.scrap_alloy>=2);
  assert.equal(r.bag.cable,1);
  activateNode(r,r.level.nodes[0].id,600);
  assert.equal(enterExit(r,r.level.exit,601),'complete');
  assert.ok(r.extracted.scrap_alloy>=2);
});
test('failure assists remain FTUE-only, while ordinary raids are unchanged',()=>{
  for(const attempts of [0,1,2,3,100]){
    const r=setup('retry-'+attempts,attempts),cfg=ftueAssist(attempts);
    assert.equal(r.ftue,cfg);
    assert.equal(r.level.enemies[0].health,Math.max(1,FTUE.opening.soloHealth*cfg.healthMul));
    takeDamage(r,20,10);
    assert.equal(r.health,100-20*cfg.damageMul);
  }
  const protectedRound=setup('protected',2);protectedRound.bag.scrap_alloy=2;
  takeDamage(protectedRound,1e9,protectedRound.deadline+100);
  assert.equal(protectedRound.over,false);
  assert.equal(protectedRound.health,1);
  assert.equal(protectedRound.bag.scrap_alloy,2);
  tickRound(protectedRound,protectedRound.deadline+1000);
  assert.ok(protectedRound.remainingMs>0);
  const regular=createRound('regular',0),before=JSON.stringify(regular);
  initFtueRound(regular,{ftue:false},{getItem(){throw Error('non-FTUE storage read');}});
  assert.equal(JSON.stringify(regular),before);
});
