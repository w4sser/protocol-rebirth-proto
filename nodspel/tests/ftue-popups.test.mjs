import test from 'node:test';
import assert from 'node:assert/strict';
import {createFtuePopups,tickFtuePopups,popupView,FTUE_POPUP_TIMED_MS,FTUE_POPUP_DELAY_MS} from '../ftue-popups.js?v=2.28.114';

const step=s=>popupView(s)?.step??null;

test('lessons come one at a time: move, shoot, find the hostile, find BIT, then done',()=>{
  const s=createFtuePopups({startX:0,startZ:0,startMs:0});
  tickFtuePopups(s,{x:0,z:0},10);assert.equal(step(s),'move','move shows at once');
  tickFtuePopups(s,{x:1,z:0},5000);assert.equal(step(s),'move','stays until the player has moved');
  tickFtuePopups(s,{x:3.2,z:0},5100);assert.equal(step(s),null,'short gap between cards');
  tickFtuePopups(s,{x:3.2,z:0},5100+FTUE_POPUP_DELAY_MS);assert.equal(step(s),'shoot');
  tickFtuePopups(s,{x:3.2,z:0,shots:1},7000);
  tickFtuePopups(s,{x:3.2,z:0,shots:1},7000+FTUE_POPUP_DELAY_MS);assert.equal(step(s),'hunt');
  tickFtuePopups(s,{shots:1},7000+FTUE_POPUP_DELAY_MS+FTUE_POPUP_TIMED_MS+1);assert.equal(step(s),null,'hunt card times out');
  tickFtuePopups(s,{shots:2,guardDown:true},20000);
  tickFtuePopups(s,{shots:2,guardDown:true},20000+FTUE_POPUP_DELAY_MS);assert.equal(step(s),'signal');
  tickFtuePopups(s,{guardDown:true,bitFound:true},25000);
  tickFtuePopups(s,{guardDown:true,bitFound:true},25000+FTUE_POPUP_DELAY_MS);assert.equal(step(s),'found');
  tickFtuePopups(s,{guardDown:true,bitFound:true},25000+FTUE_POPUP_DELAY_MS+FTUE_POPUP_TIMED_MS+1);
  assert.equal(s.step,'done');assert.equal(step(s),null);
});

test('a player who skips ahead jumps straight to the matching card',()=>{
  const s=createFtuePopups({startMs:0});
  tickFtuePopups(s,{x:0,z:0,guardDown:true},100);
  tickFtuePopups(s,{x:0,z:0,guardDown:true},100+FTUE_POPUP_DELAY_MS);
  assert.equal(step(s),'signal');
});
