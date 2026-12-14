import test from 'node:test';
import assert from 'node:assert/strict';
import {RULES} from '../levels.js';
import {createWeapon,fireWeapon,shotReadyIn,applyMagOverride} from '../weapon.js';

const dir={x:0,z:-1},pos={x:0,z:0};

test('controls tuning: the shot buffer lives in data',()=>{
  assert.ok(RULES.shooting.shotBufferMs>=100&&RULES.shooting.shotBufferMs<=300);
});

test('shotReadyIn: ready now, between shots, reloading, and dry',()=>{
  const w=createWeapon(Infinity,null),rule=RULES.weapon;
  assert.equal(shotReadyIn(w,0),0);
  assert.ok(fireWeapon(w,pos,dir,0));
  assert.equal(shotReadyIn(w,50),rule.shotIntervalMs-50,'between shots: waits for the interval');
  // A release inside the interval is within the buffer, so it is kept instead of dropped.
  assert.ok(shotReadyIn(w,50)<=RULES.shooting.shotBufferMs);
  // Empty the magazine: readiness follows the next reloaded round.
  let t=0;while(w.ammo>0){t+=rule.shotIntervalMs;fireWeapon(w,pos,dir,t);}
  const wait=shotReadyIn(w,t);assert.ok(wait>0&&wait<=rule.reloadMs);
  assert.ok(fireWeapon(w,pos,dir,t+wait),'fires exactly when readiness says so');
  const dry=createWeapon(1,null);fireWeapon(dry,pos,dir,0);
  assert.equal(shotReadyIn(dry,1000),Infinity,'no ammo and nothing to reload: never ready, no buffer');
});

test('magazine A/B override keeps total ammo and respects the clamp',()=>{
  const base=RULES.weapon.capacity,w=createWeapon(30,null);applyMagOverride(w,4);
  assert.equal(w.rule.capacity,4);assert.equal(w.ammo,4);assert.equal(w.ammo+w.reserve,30);
  assert.equal(RULES.weapon.capacity,base,'the shared default is untouched');
  // Six back-to-back shots inside one reload interval all fire; the seventh has nothing left.
  const quick=createWeapon(30,{...RULES.weapon,id:'basic_carbine',reloadMs:5000,shotIntervalMs:80});applyMagOverride(quick,6);
  let t=0,fired=0;while(fireWeapon(quick,pos,dir,t)){fired++;t+=80;}
  assert.equal(fired,6);
  const big=createWeapon(Infinity,null);applyMagOverride(big,99);assert.equal(big.rule.capacity,RULES.weaponClamp.capacity[1]);
  assert.equal(applyMagOverride(createWeapon(10,null),0),false);
});
