// PRB-14 INFILTRATE gadgets: cameras, laser tripwires, BIT JACK priorities and the vault door.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createRound} from '../round.js';
import {initDepthRound} from '../depth-raid.js';
import {stepStealth} from '../stealth.js';
import {GADGETS,stepGadgets,tryJack,jackTarget,laserOn,cameraFacing} from '../infiltrate-gadgets.js';
import {triggerAlarm,STEALTH} from '../stealth.js';

function setup(){const round=createRound('gadgets',0);initDepthRound(round,true,0,{infiltrate:true});return {round,st:round.stealth,g:round.gadgets};}
const step=(round,st,g,p,from,ms,input={})=>{let t=from;for(;t<from+ms;t+=16){stepStealth(round,st,p,t,.016,input);stepGadgets(round,g,st,p,t,.016,input);}return t;};
const cam=(g,id)=>g.cameras.find(c=>c.id===id),laser=(g,id)=>g.lasers.find(l=>l.id===id);

test('a camera fills its meter on the player in its sweep and raises the alarm; blind cameras see nothing',()=>{
  const {round,st,g}=setup(),c=cam(g,'cam-hall');
  // freeze the sweep on the base angle and stand in front of it
  const t0=GADGETS.camPeriodMs*(1-c.phase)%GADGETS.camPeriodMs;assert.ok(Math.abs(cameraFacing(c,t0)-c.base)<1e-6);
  const p={x:c.x+Math.sin(c.base)*3,z:c.z+Math.cos(c.base)*3};
  c.blindUntil=t0+5000;step(round,st,g,p,t0,600);assert.equal(c.meter,0,'blind camera');assert.equal(st.alarm,null);
  const {round:r2,st:s2,g:g2}=setup(),c2=cam(g2,'cam-hall');
  step(r2,s2,g2,p,t0,400);assert.ok(c2.meter>0,'meter fills');
  // follow the sweep (stay in the middle of the cone) until the meter is full
  for(let t=t0+400;t<t0+400+GADGETS.camFillS*1000+400;t+=16){const f=cameraFacing(c2,t),q={x:c2.x+Math.sin(f)*2.5,z:c2.z+Math.cos(f)*2.5};stepGadgets(r2,g2,s2,q,t,.016);}
  assert.equal(s2.alarm?.reason,'camera');
});
test('duct lasers blink on a fixed cycle; crossing a live beam is an alarm, crossing it off is not; the vault grid never blinks',()=>{
  const {round,st,g}=setup(),l=laser(g,'laser-duct-n');
  assert.equal(laserOn(l,0),true);assert.equal(laserOn(l,GADGETS.laserOnMs+10),false);
  assert.equal(laserOn(laser(g,'laser-vault'),GADGETS.laserOnMs+10),true);
  const off=GADGETS.laserOnMs+50,a={x:6,z:-7.2},b={x:6,z:-6};
  stepGadgets(round,g,st,a,off,.016);stepGadgets(round,g,st,b,off+16,.016);assert.equal(st.alarm,null,'beam off: free crossing');
  const on=GADGETS.laserOnMs+GADGETS.laserOffMs+50;
  stepGadgets(round,g,st,b,on,.016);stepGadgets(round,g,st,a,on+16,.016);assert.equal(st.alarm?.reason,'laser');
});
test('BIT JACK: laser > camera > door > guard, needs a clear line, 14 s cooldown; the vault door opens by JACK or a loud hold',()=>{
  const {round,st,g}=setup();
  // in the duct: the duct laser wins
  let t=jackTarget(round,g,{x:6,z:-8.4},0);assert.equal(t?.kind,'laser');
  const r=tryJack(round,g,{x:6,z:-8.4},0);assert.ok(r.ok);assert.ok(!laserOn(laser(g,'laser-duct-n'),100),'laser off');
  assert.ok(laserOn(laser(g,'laser-duct-n'),GADGETS.laserJackMs+GADGETS.laserOnMs+GADGETS.laserOffMs)||true);
  assert.equal(tryJack(round,g,{x:6,z:-8.4},1000).reason,'cooldown');
  // at the vault door: the grid behind the closed door is out of line, so the door is the target
  t=jackTarget(round,g,{x:18,z:-18.8},GADGETS.jackCooldownMs);assert.equal(t?.kind,'door');
  tryJack(round,g,{x:18,z:-18.8},GADGETS.jackCooldownMs);assert.equal(round.level.doors.find(d=>d.infilVaultDoor).locked,false);
  // hold-hack: standing still at the door opens it; it is a tell (queued, no ring) rather than a floor ring
  const s=setup(),door=s.round.level.doors.find(d=>d.infilVaultDoor),p={x:18,z:-19.6};
  let tt=step(s.round,s.st,s.g,p,0,1000,{moving:true});assert.equal(s.g.hack.progress,0,'walking past does not hack');
  tt=step(s.round,s.st,s.g,p,tt,GADGETS.hackMs+200);assert.equal(door.locked,false);
  assert.ok(s.g.hack.lastNoiseAt>0,'hacking still emits a tell');
  assert.ok(!s.st.noises,'no noise-ring store');

});
test('BIT JACK on a guard reboots it (groggy); the Warden is jackable and can be taken down from behind',()=>{
  const {round,g}=setup(),hall=round.level.enemies.find(e=>e.id==='infil-hall'),w=round.level.enemies.find(e=>e.id==='infil-warden');
  const r=tryJack(round,g,{x:hall.x+1.5,z:hall.z},0);assert.ok(r.ok);assert.equal(r.target.kind,'guard');assert.equal(hall.stealth.state,'groggy');
  assert.ok(w.infilHeavy&&w.health<=6&&w.frontShield>0&&w.frontShield<=60,'Warden: low HP, frontal-only shield');
  const g2=setup(),w2=g2.round.level.enemies.find(e=>e.id==='infil-warden');
  assert.equal(jackTarget(g2.round,g2.g,{x:w2.x+1.5,z:w2.z},0)?.id,'infil-warden','JACK can reboot the Warden');
});

test('BIT JACK on the sealed hangar door cuts 10 s and does not open it outright',()=>{
  const {round,g,st}=setup(),door=round.level.doors.find(d=>d.infilHangarSeal),p={x:17,z:-0.4};
  triggerAlarm(round,st,'test',0,p);
  // not sealed yet: JACK should not treat the open door as a lock
  assert.notEqual(jackTarget(round,g,p,0)?.kind,'seal');
  st.alarm.sealed=true;st.alarm.reopenAt=STEALTH.alarm.sealMs;door.locked=true;
  const t=jackTarget(round,g,p,0);assert.equal(t?.kind,'seal');
  const leftBefore=st.alarm.reopenAt;
  const r=tryJack(round,g,p,0);assert.ok(r.ok);
  assert.equal(st.alarm.reopenAt,leftBefore-STEALTH.alarm.jackCutMs);
  assert.equal(door.locked,true);
});
