// FTUE lesson popups (playtest Dec 2026): one non-blocking card at a time, each closed by doing
// the thing it asks -- move, then shoot, then find the hostile, then find BIT, then get out.
// Pure state, no DOM: game.mjs renders #ftue-popup from popupView(). The raid never pauses.
export const FTUE_POPUP_MOVE_METERS=3;
export const FTUE_POPUP_TIMED_MS=6000;
export const FTUE_POPUP_DELAY_MS=900;

export const FTUE_POPUPS=Object.freeze({
  move:{title:'MOVE',body:'Drag the left stick to walk.',icon:'hint-drag',until:'moved'},
  shoot:{title:'SHOOT',body:'Drag the right stick to aim. Release to fire.',icon:'hint-tap',until:'shot'},
  hunt:{title:'FIND THE HOSTILE',body:'Something is moving in the next room. Take it down.',icon:'aim',timed:true},
  signal:{title:'A SIGNAL',body:'Something is calling from the last room. Find it.',icon:'bit-face',timed:true},
  found:{title:'BIT IS AWAKE',body:'Get to the exit together.',icon:'bit-face',timed:true},
});
const ORDER=['move','shoot','hunt','signal','found'];

export function createFtuePopups({startX=0,startZ=0,startMs=0}={}){
  return {step:'move',startX,startZ,since:startMs,shownAt:startMs,visible:true};
}
function go(state,step,now){state.step=step;state.since=now;state.shownAt=now+FTUE_POPUP_DELAY_MS;state.visible=false;}

// facts: {x,z,shots,guardDown,bitFound}. Returns true when what should show changed.
export function tickFtuePopups(state,{x=0,z=0,shots=0,guardDown=false,bitFound=false}={},now=0){
  const before=state.step+'|'+state.visible;
  if(state.step==='move'&&Math.hypot(x-state.startX,z-state.startZ)>=FTUE_POPUP_MOVE_METERS)go(state,'shoot',now);
  if(state.step==='shoot'&&shots>0)go(state,'hunt',now);
  // Events can jump ahead (a player who kills the guard before reading the hunt card).
  if(guardDown&&ORDER.indexOf(state.step)<ORDER.indexOf('signal'))go(state,'signal',now);
  if(bitFound&&ORDER.indexOf(state.step)<ORDER.indexOf('found'))go(state,'found',now);
  if(state.step!=='done'){
    const def=FTUE_POPUPS[state.step];
    if(def.timed&&now-state.shownAt>=FTUE_POPUP_TIMED_MS){state.visible=false;if(state.step==='found')state.step='done';}
    else state.visible=now>=state.shownAt;
  }else state.visible=false;
  return before!==state.step+'|'+state.visible;
}
export function popupView(state){
  if(!state||state.step==='done'||!state.visible)return null;
  return {step:state.step,...FTUE_POPUPS[state.step]};
}
