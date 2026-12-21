// Shooting test 1, the focus cone (Robert / Magnus 20 Dec 2026): hold to narrow, release fires inside the cone with no
// aim assist; full focus is a focused (double damage) hit; a tap is wide hip fire.
import test from 'node:test';
import assert from 'node:assert/strict';
import {RULES} from '../levels.js';
import {stepFocus,focusHalfDeg,focusCrit,readAimMode} from '../aim-mode.js';
import {createWeapon,fireAimedWeapon,assistAim} from '../weapon.js';
import {createRound} from '../round.js';

const F=RULES.shooting.focus;
test('focus narrows while held standing still, widens again while moving (by speed), and resets on release',()=>{
  let l=0;for(let t=0;t<F.focusMs;t+=16)l=stepFocus(l,16,true,false,F);
  assert.ok(focusCrit(l,F),'full focus after focusMs');
  assert.ok(Math.abs(focusHalfDeg(1,F)-F.minSpreadDeg)<1e-9&&focusHalfDeg(0,F)===F.maxSpreadDeg);
  let w=0;for(let t=0;t<F.focusMs;t+=16)w=stepFocus(w,16,true,true,F);
  assert.equal(w,0,'running never focuses');
  let run=1;for(let t=0;t<F.moveSpreadMs;t+=16)run=stepFocus(run,16,true,1,F);
  assert.equal(run,0,'full speed spreads a full focus back to wide in moveSpreadMs');
  let step=1;for(let t=0;t<F.moveSpreadMs;t+=16)step=stepFocus(step,16,true,.4,F);
  assert.ok(step>0&&step<1,'a small step spreads it slower');
  assert.equal(stepFocus(.5,16,true,F.moveDeadzone*.5,F)>.5,true,'drift inside the deadzone still focuses');
  assert.equal(stepFocus(.8,16,false,false,F),0,'letting go spends it');
  assert.equal(readAimMode({getItem:()=>'nonsense'}),'classic');
});
test('a focused shot ignores aim assist, stays inside its cone, and full focus doubles damage',()=>{
  const round=createRound('focus',0),pos={x:0,z:0},dir={x:1,z:0};
  // an enemy just off the aim line that Classic assist would snap to
  round.level.enemies=[{id:'e',kind:'enemy',type:'grunt',x:6,z:.5,r:.48,health:5,active:true}];
  const focused=fireAimedWeapon(createWeapon(),round,pos,dir,10,[],false,false,{halfDeg:F.minSpreadDeg,crit:true,critMul:F.critDamageMul});
  const ang=s=>Math.abs(Math.atan2(s.dz,s.dx))*180/Math.PI;
  assert.ok(assistAim(pos,dir,round.level.enemies,[],RULES.weapon,false).target,'classic assist would snap to it');
  assert.ok(!focused.aimAssisted&&ang(focused)<=F.minSpreadDeg+1e-6,'focus leaves inside its own cone');
  assert.equal(focused.focusCrit,true);assert.equal(focused.focused,true,'no homing on a focus shot');assert.equal(focused.damageScale,F.critDamageMul);
  const wide=fireAimedWeapon(createWeapon(),round,pos,dir,10,[],false,false,{halfDeg:F.maxSpreadDeg,crit:false,critMul:2});
  assert.ok(!wide.focusCrit&&wide.damageScale==null&&ang(wide)<=F.maxSpreadDeg+1e-6);
});

// Shooting test 3, impact: a focused hit that does not kill shoves and staggers; a plain hit does neither.
import '../../data/items.js';import '../../data/raid-dead-air.js';
import {stepWeapon} from '../weapon.js';
import {initDepthRound} from '../depth-raid.js';
test('a focused hit shoves the enemy back and staggers it; a plain hit does not',()=>{
  const run=crit=>{
    const round=createRound('impact',0);initDepthRound(round,true,0,{deadAir:true});
    const w=createWeapon(),e=round.level.enemies.find(x=>x.id==='deadair-hall');
    round.level.enemies=[e];Object.assign(e,{x:11,z:0,patrol:null,health:10,aggro:true,facing:-Math.PI/2});
    fireAimedWeapon(w,round,{x:7,z:0},{x:1,z:0},10,round.level.walls,false,false,{halfDeg:0,crit,critMul:F.critDamageMul});
    for(let t=26;t<600;t+=16)stepWeapon(w,round,t,.016,round.level.walls);
    return {e,feel:round.hitFeel};
  };
  const hit=run(true),plain=run(false);
  assert.ok(hit.e.health<10&&plain.e.health<10,'both hit');
  assert.ok(10-hit.e.health>10-plain.e.health,'focused hit does more damage');
  assert.ok(hit.e.x>11+F.critKnockback*.9,'focused hit shoves');assert.ok(Math.abs(plain.e.x-11)<1e-6,'plain hit does not');
  assert.ok(hit.e.stunnedUntil>0&&!plain.e.stunnedUntil,'focused hit staggers');
  assert.equal(hit.feel.focus,true);assert.ok(!plain.feel.focus);
});

// Shooting test 2, Auto: the nearest awake enemy in range with a clear line; sleepers and generators are left alone.
import {pickAutoTarget} from '../aim-mode.js';
test('auto mode picks the nearest awake enemy in range and line of sight',()=>{
  const p={x:0,z:0},E=(id,x,extra={})=>({id,kind:'enemy',x,z:0,health:2,active:true,...extra});
  const enemies=[E('far',6),E('near-asleep',2,{sleeping:true}),E('gen',1,{type:'generator'}),E('behind-wall',3),E('ok',4),E('dead',1.5,{health:0})];
  assert.equal(pickAutoTarget(p,enemies,7,e=>e.id!=='behind-wall')?.id,'ok');
  assert.equal(pickAutoTarget(p,enemies,3.5,e=>e.id!=='behind-wall'),null,'nothing awake in range');
});

// Shooting test 4, Echo: the nearest awake enemy inside the facing cone.
import {pickConeTarget} from '../aim-mode.js';
test('echo mode picks only what is inside the facing cone',()=>{
  const p={x:0,z:0},E=(id,x,z,extra={})=>({id,kind:'enemy',x,z,health:2,active:true,...extra}),half=RULES.shooting.echo.coneHalfDeg*Math.PI/180;
  const enemies=[E('side',0,2),E('ahead',4,.5),E('nearer-but-off',1.5,1.5),E('asleep',2,0,{sleeping:true})];
  assert.equal(pickConeTarget(p,{x:1,z:0},half,enemies,7,()=>true)?.id,'ahead');
  assert.equal(pickConeTarget(p,{x:0,z:1},half,enemies,7,()=>true)?.id,'side');
  assert.equal(pickConeTarget(p,{x:-1,z:0},half,enemies,7,()=>true),null);
});

// Pierce (Robert 21 Dec 2026): kill-through for every shot, through survivors for a focused one, at most maxTargets.
test('pierce: a killing shot flies on to the next enemy; a tough one stops it; a focused shot passes survivors; x-kill recorded',()=>{
  const P=RULES.shooting.pierce;
  const lane=(healths,focus)=>{
    const round=createRound('pierce',0);initDepthRound(round,true,0,{deadAir:true});
    const w=createWeapon(),proto=round.level.enemies.find(x=>x.id==='deadair-hall');
    round.level.enemies=healths.map((h,i)=>({...proto,id:'p'+i,x:9+i*.9,z:0,patrol:null,health:h,maxHealth:h,aggro:true,facing:-Math.PI/2}));
    fireAimedWeapon(w,round,{x:7,z:0},{x:1,z:0},10,round.level.walls,false,false,focus);
    for(let t=26;t<900;t+=16)stepWeapon(w,round,t,.016,round.level.walls);
    return round;
  };
  const swarm=lane([1,1,1,1]);
  assert.deepEqual(swarm.level.enemies.map(e=>e.health),[0,0,0,1],'three one-hit enemies in a row drop, the fourth is past maxTargets');
  assert.equal(swarm.multiKill?.count,P.maxTargets);
  const wall=lane([1,9,1]);
  assert.deepEqual(wall.level.enemies.map(e=>e.health>0),[false,true,true],'a tough enemy stops a plain shot');
  assert.ok(!wall.multiKill);
  const focused=lane([9,1],{halfDeg:0,crit:true,critMul:RULES.shooting.focus.critDamageMul});
  assert.ok(focused.level.enemies[0].health>0&&focused.level.enemies[1].health===0,'a focused shot passes a survivor and drops the next');
});
