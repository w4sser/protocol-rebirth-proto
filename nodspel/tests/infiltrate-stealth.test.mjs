// PRB-14 INFILTRATE stealth brain: suspicion, sight occlusion, the state machine, the radio window,
// visual noise, the powered-down sleeper, takedowns and the one-way alarm (lockdown, bulkheads, waves).
import test from 'node:test';
import assert from 'node:assert/strict';
import {createRound,hitEnemy} from '../round.js';
import {initDepthRound,inDepthExtract} from '../depth-raid.js';
import {STEALTH,stepStealth,emitNoise,hears,guardSees,suspicionRate,triggerAlarm,takedownCandidate,stealthObstacles,reinforcementSpawns,guardUnaware} from '../stealth.js';
import {INFIL_KEY} from '../infiltrate-level.js';

function setup(){
  const round=createRound('stealth-test',0);initDepthRound(round,true,0,{infiltrate:true});
  return {round,st:round.stealth,obs:stealthObstacles(round.level),g:id=>round.level.enemies.find(e=>e.id===id)};
}
// run the brain for ms at 60 Hz with the player at p
function run(round,st,p,from,ms,input={}){let t=from;for(;t<from+ms;t+=16)stepStealth(round,st,p,t,.016,input);return t;}
const front=(e,d)=>({x:e.x+Math.sin(e.facing)*d,z:e.z+Math.cos(e.facing)*d});
const behind=(e,d)=>({x:e.x-Math.sin(e.facing)*d,z:e.z-Math.cos(e.facing)*d});

test('suspicion fills faster up close, moving fast and with a full bag; sneaking is slower',()=>{
  const near=suspicionRate(1,6),far=suspicionRate(5.5,6);
  assert.ok(near>far*1.8,'close is much faster');
  assert.ok(suspicionRate(3,6,{running:true})>suspicionRate(3,6,{moving:true}));
  assert.ok(suspicionRate(3,6,{moving:true})>suspicionRate(3,6,{}));
  assert.ok(suspicionRate(3,6,{bag:1.5})>suspicionRate(3,6,{bag:1}));
  assert.ok(Math.abs(1/suspicionRate(0,6,{moving:true})-STEALTH.fillNearS)<1e-9);
});

test('a guard sees the player in its cone with a clear line, not behind it and not through a wall',()=>{
  const {round,obs,g}=setup(),e=g('infil-dock');
  e.stealth.state='patrol';
  assert.ok(guardSees(e,front(e,3),obs,round),'in front');
  assert.ok(!guardSees(e,behind(e,3),obs,round),'behind');
  assert.ok(!guardSees(e,{x:e.x+Math.sin(e.facing)*3,z:e.z-6},obs,round),'through the north wall');
});

test('state machine: patrol -> suspicious -> alert, then search -> return -> patrol once sight is lost',()=>{
  const {round,st,g}=setup(),e=g('infil-dock'),p=front(e,4);
  let t=run(round,st,p,0,300);
  assert.equal(e.stealth.state,'suspicious');assert.ok(e.stealth.sus>0&&e.stealth.sus<1);
  t=run(round,st,p,t,2600);
  assert.equal(e.stealth.state,'alert');assert.equal(e.aggro,true);
  const hidden={x:-6,z:-30}; // far away in the barracks
  // kill the radio so the alarm does not interfere, then lose sight
  e.stealth.radioAt=null;
  t=run(round,st,hidden,t,STEALTH.lostSightMs+200);
  assert.equal(e.stealth.state,'search');assert.equal(e.aggro,false);
  t=run(round,st,hidden,t,25000);
  assert.ok(['return','patrol'].includes(e.stealth.state),e.stealth.state);
  assert.equal(st.alarm,null);
});

test('radio: an alerted guard alive after 2.5 s raises the alarm; killing it first does not',()=>{
  const a=setup(),e=a.g('infil-dock');
  let t=run(a.round,a.st,front(e,2),0,2000);
  assert.equal(e.stealth.state,'alert');
  t=run(a.round,a.st,front(e,2),t,STEALTH.radioMs+100);
  assert.ok(a.st.alarm,'alarm after the radio window');assert.equal(a.st.alarm.reason,'radio');
  const b=setup(),f=b.g('infil-dock');
  let u=run(b.round,b.st,front(f,2),0,2000);
  assert.equal(f.stealth.state,'alert');
  hitEnemy(b.round,f.id,u,99,front(f,2));
  u=run(b.round,b.st,front(f,2),u,STEALTH.radioMs+500);
  assert.equal(b.st.alarm,null,'no alarm when the guard dies inside the window');
});

test('an unaware guard shot in the back drops in one hit; an alerted one takes normal damage',()=>{
  const {round,g}=setup(),e=g('infil-hall');
  assert.ok(guardUnaware(e));
  hitEnemy(round,e.id,10,1,behind(e,3));
  assert.equal(e.health,0,'back shot drops it');
  const f=g('infil-dock');f.stealth.state='alert';f.aggro=true;hitEnemy(round,f.id,10,1,behind(f,3));
  assert.ok(f.health>0,'alerted guard survives one shot');
});

test('noise is visual and local: guards inside the ring investigate, walls halve the radius',()=>{
  const {round,st,obs,g}=setup(),e=g('infil-dock');
  const n=emitNoise(st,e.x+3,e.z+3,'run',0);
  assert.equal(n.r,STEALTH.noise.run);assert.ok(st.noises.includes(n),'kept for the ring');
  assert.ok(hears(e,{x:e.x+2,z:e.z,r:3.5},obs));
  assert.ok(!hears(e,{x:e.x+5,z:e.z,r:3.5},obs),'outside the ring');
  // the hall guard behind the dock's north wall hears a shot only within half the radius
  const hall=g('infil-hall');const shot={x:hall.x,z:-3,r:12};
  assert.equal(hears(hall,shot,obs),Math.hypot(hall.x-shot.x,hall.z-shot.z)<=6);
  emitNoise(st,e.x+2,e.z,'shot',100);stepStealth(round,st,{x:-6,z:-30},116,.016,{});
  assert.equal(e.stealth.state,'investigate');assert.ok(e.stealth.sus>0);
});

test('the powered-down sleeper ignores sight, wakes on running or a shot nearby, and can be taken down',()=>{
  const {round,st,g}=setup(),e=g('infil-sleeper');
  assert.equal(e.stealth.state,'asleep');
  run(round,st,front(e,2),0,3000,{moving:true});
  assert.equal(e.stealth.state,'asleep','walking past is fine');
  assert.equal(takedownCandidate(round,{x:e.x+.8,z:e.z})?.id,e.id,'sleeper can be taken down from any side');
  run(round,st,{x:e.x+2.5,z:e.z},3000,500,{moving:true,running:true});
  assert.ok(['groggy','investigate'].includes(e.stealth.state),e.stealth.state);
});

test('takedown only from behind an unaware guard',()=>{
  const {round,g}=setup(),e=g('infil-hall');
  assert.equal(takedownCandidate(round,behind(e,.9))?.id,e.id);
  assert.equal(takedownCandidate(round,front(e,.9)),null);
  e.stealth.state='alert';assert.equal(takedownCandidate(round,behind(e,.9)),null);
});

test('alarm: 60 s lockdown seals the hangar for a while then reopens; bulkheads never trap the player; waves arrive; loot is kept',()=>{
  const {round,st,g}=setup();
  round.bag={scrap_alloy:3};
  const player={x:0,z:-14}; // hall, card not taken yet
  triggerAlarm(round,st,'test',0,player);
  assert.ok(st.alarm);assert.equal(triggerAlarm(round,st,'again',10,player),false,'one-way');
  const door=id=>round.level.doors.find(d=>d.id===id);
  assert.equal(door('infil-bh-dock').locked,true,'dock sealed');
  assert.equal(door('infil-bh-vault').locked,true,'vault sealed');
  assert.equal(door('infil-bh-barracks').locked,false,'barracks stays open while the keycard is still inside');
  assert.notEqual(g('infil-sleeper').stealth.state,'asleep','alarm wakes the sleeper');
  let t=run(round,st,player,0,STEALTH.alarm.waves[0].at+100);
  assert.ok(round.level.enemies.some(e=>e.infilReinforcement),'first wave');
  t=run(round,st,{x:17,z:-3},t,STEALTH.alarm.lockdownMs-t+100);
  assert.equal(st.alarm.sealed,true);assert.equal(round.depth.extractOpen,false);
  round.health=1e6;
  t=run(round,st,{x:17,z:-3},t,STEALTH.alarm.sealMs+100);
  assert.equal(st.alarm.sealed,false);assert.equal(round.depth.extractOpen,true);
  assert.deepEqual(round.bag,{scrap_alloy:3},'the alarm never touches the bag');
  assert.equal(round.over,false);
});

test('alarm while standing in a dead-end room keeps that room open; barracks seals once the card is out',()=>{
  const {round,st}=setup();round.keys=[INFIL_KEY];
  round.level.lootBoxes.find(b=>b.infilCard).collected=true;
  triggerAlarm(round,st,'test',0,{x:18,z:-27}); // in the vault
  const door=id=>round.level.doors.find(d=>d.id===id);
  assert.equal(door('infil-bh-vault').locked,false);assert.equal(door('infil-bh-barracks').locked,true);
});

test('reinforcements spawn away from the player and never behind a sealed bulkhead',()=>{
  const {round,st}=setup();
  triggerAlarm(round,st,'test',0,{x:17,z:-3});
  const pts=reinforcementSpawns(round,{x:17,z:-3},STEALTH.alarm.waves[0].count);
  assert.equal(pts.length,STEALTH.alarm.waves[0].count);
  for(const p of pts)assert.ok(Math.hypot(p.x-17,p.z+3)>=9);
  assert.ok(!pts.some(p=>p.z>-4.5&&p.x<4),'not inside the sealed dock');
});

test('PR5: reinforcements are about half of before, warned ahead, from a named direction, and arrive one at a time',()=>{
  const {round,st}=setup(),player={x:17,z:-3};
  const total=STEALTH.alarm.waves.reduce((n,w)=>n+w.count,0);
  assert.ok(total<=5,'was 9 guards, now '+total);
  assert.ok(STEALTH.alarm.waves.every(w=>w.count<=2),'no big dumps');
  triggerAlarm(round,st,'test',0,player);
  const warns=[],spawnAt=[];let t=0,max=0;
  for(;t<STEALTH.alarm.lockdownMs+2000;t+=16){
    const before=round.level.enemies.filter(e=>e.infilReinforcement).length;
    for(const ev of stepStealth(round,st,player,t,.016,{},undefined))if(ev.type==='rf-warning')warns.push({t,ev});
    const n=round.level.enemies.filter(e=>e.infilReinforcement).length;if(n>before)spawnAt.push(t);
    max=Math.max(max,round.level.enemies.filter(e=>e.infilReinforcement&&e.health>0).length);
    round.health=1e6;
  }
  assert.equal(warns.length,STEALTH.alarm.waves.length,'every wave is announced');
  assert.ok(warns.every(w=>w.ev.name&&w.ev.count>0&&Number.isFinite(w.ev.x)&&Number.isFinite(w.ev.z)),'with a name and a place');
  assert.ok(warns[0].t<=STEALTH.alarm.waves[0].at-STEALTH.alarm.warnMs+40,'announced '+STEALTH.alarm.warnMs+' ms ahead');
  assert.equal(spawnAt.length,total,'one guard per spawn');
  assert.ok(spawnAt[1]-spawnAt[0]>=STEALTH.alarm.staggerMs-40,'staggered, not dumped together');
});
