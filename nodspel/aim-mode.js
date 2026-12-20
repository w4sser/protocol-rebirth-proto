// Shooting test modes (Robert / Magnus, 20 Dec 2026: drag-aim felt like a rail shooter). Pure logic + the
// settings row; game.mjs owns input and rendering. Modes: 'classic' (aim assist, today's game) and 'focus'
// (hold to narrow a cone, release fires inside it with no assist; data: DATA.raidCombat.focus).
export const AIM_MODES=Object.freeze(['classic','focus']);
const KEY='pr.aimMode';
export function readAimMode(storage=globalThis.localStorage){
  try{const v=storage?.getItem(KEY);return AIM_MODES.includes(v)?v:'classic';}catch{return 'classic';}
}
export function writeAimMode(mode,storage=globalThis.localStorage){try{storage?.setItem(KEY,mode);}catch{}}
// Focus 0..1 grows while the aim is held (slower while moving) and is spent by the shot / a new gesture.
export function stepFocus(level,dtMs,held,moving,F){
  if(!held)return 0;
  return Math.min(1,level+dtMs/F.focusMs*(moving?F.moveFocusMul:1));
}
// Ease-out: most of the narrowing happens early, the last bit is the reward for waiting.
export function focusHalfDeg(level,F){const k=1-(1-level)*(1-level);return F.maxSpreadDeg+(F.minSpreadDeg-F.maxSpreadDeg)*k;}
export const focusCrit=(level,F)=>level>=F.critAt;
export function createAimModeUI({document,container,get,set}){
  const group=document.createElement('fieldset');group.className='quality-settings';
  const legend=document.createElement('legend');legend.textContent='Aim';group.append(legend);
  const row=document.createElement('div');row.className='quality-row';
  const labels={classic:'Classic',focus:'Focus cone'},buttons=AIM_MODES.map(mode=>{
    const b=document.createElement('button');b.type='button';b.textContent=labels[mode];b.dataset.mode=mode;
    b.onclick=()=>{set(mode);render();};row.append(b);return b;});
  function render(){for(const b of buttons)b.setAttribute('aria-pressed',String(b.dataset.mode===get()));}
  render();group.append(row);container.append(group);
  return group;
}
