// Shooting test modes (Robert / Magnus, 20 Dec 2026: drag-aim felt like a rail shooter). Pure logic + the
// settings row; game.mjs owns input and rendering. Modes: 'classic' (aim assist, today's game) and 'focus'
// (hold to narrow a cone, release fires inside it with no assist; data: DATA.raidCombat.focus) and 'auto'
// (stand still to fire at the nearest enemy; data: DATA.raidCombat.autoFire) and 'echo' (fires at whatever enters the
// cone in front of you, walking or not; data: DATA.raidCombat.echo).
export const AIM_MODES=Object.freeze(['classic','focus','auto','echo']);
const KEY='pr.aimMode';
export function readAimMode(storage=globalThis.localStorage){
  try{const v=storage?.getItem(KEY);return AIM_MODES.includes(v)?v:'classic';}catch{return 'classic';}
}
export function writeAimMode(mode,storage=globalThis.localStorage){try{storage?.setItem(KEY,mode);}catch{}}
// Focus 0..1 grows while the aim is held and you stand still, drains (the cone widens) while you move, scaled by
// how fast (move: 0..1 of full run speed; true/false still work), and is spent by the shot / a new gesture.
export function stepFocus(level,dtMs,held,move,F){
  if(!held)return 0;
  const m=Math.max(0,Math.min(1,+move||0));
  if(m>F.moveDeadzone)return Math.max(0,level-dtMs/F.moveSpreadMs*m);
  return Math.min(1,level+dtMs/F.focusMs);
}
// Ease-out: most of the narrowing happens early, the last bit is the reward for waiting.
export function focusHalfDeg(level,F){const k=1-(1-level)*(1-level);return F.maxSpreadDeg+(F.minSpreadDeg-F.maxSpreadDeg)*k;}
export const focusCrit=(level,F)=>level>=F.critAt;
export function createAimModeUI({document,container,get,set}){
  const group=document.createElement('fieldset');group.className='quality-settings';
  const legend=document.createElement('legend');legend.textContent='Aim';group.append(legend);
  const row=document.createElement('div');row.className='quality-row';
  const labels={classic:'Classic',focus:'Focus cone',auto:'Auto (stand still)',echo:'Echo (cone)'},buttons=AIM_MODES.map(mode=>{
    const b=document.createElement('button');b.type='button';b.textContent=labels[mode];b.dataset.mode=mode;
    b.onclick=()=>{set(mode);render();};row.append(b);return b;});
  function render(){for(const b of buttons)b.setAttribute('aria-pressed',String(b.dataset.mode===get()));}
  render();group.append(row);container.append(group);
  return group;
}
// Auto mode target: the nearest awake enemy in range with a clear line (losClear supplied by the caller).
export function pickAutoTarget(position,enemies,range,losClear){
  let best=null,bd=Infinity;
  for(const e of enemies){
    if(e.kind!=='enemy'||e.health<=0||e.active===false||e.sleeping||e.deadAirDormant||e.type==='generator')continue;
    const d=Math.hypot(e.x-position.x,e.z-position.z);if(d>range||d>=bd)continue;
    if(!losClear(e))continue;best=e;bd=d;
  }
  return best;
}
// Echo mode target: the nearest awake enemy inside the facing cone (half angle in radians), in range, line clear.
export function pickConeTarget(position,facing,halfRad,enemies,range,losClear){
  const fl=Math.hypot(facing.x,facing.z)||1,fx=facing.x/fl,fz=facing.z/fl,cos=Math.cos(halfRad);
  return pickAutoTarget(position,enemies,range,e=>{const dx=e.x-position.x,dz=e.z-position.z,d=Math.hypot(dx,dz)||1;
    return (dx*fx+dz*fz)/d>=cos&&losClear(e);});
}
