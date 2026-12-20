// Shooting test 1, the focus cone (Robert / Magnus 20 Dec 2026): hold to narrow, release fires inside the cone with no
// aim assist; full focus is a focused (double damage) hit; a tap is wide hip fire.
import test from 'node:test';
import assert from 'node:assert/strict';
import {RULES} from '../levels.js';
import {stepFocus,focusHalfDeg,focusCrit,readAimMode} from '../aim-mode.js';
import {createWeapon,fireAimedWeapon,assistAim} from '../weapon.js';
import {createRound} from '../round.js';

const F=RULES.shooting.focus;
test('focus narrows while held, slower while walking, and resets on release',()=>{
  let l=0;for(let t=0;t<F.focusMs;t+=16)l=stepFocus(l,16,true,false,F);
  assert.ok(focusCrit(l,F),'full focus after focusMs');
  assert.ok(Math.abs(focusHalfDeg(1,F)-F.minSpreadDeg)<1e-9&&focusHalfDeg(0,F)===F.maxSpreadDeg);
  let w=0;for(let t=0;t<F.focusMs;t+=16)w=stepFocus(w,16,true,true,F);
  assert.ok(!focusCrit(w,F)&&w>0,'walking focuses slower');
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
