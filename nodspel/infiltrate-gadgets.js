// PRB-14 INFILTRATE gadgets (pure: no DOM, no three): sweeping cameras, laser tripwires, the vault door and
// BIT JACK. Primitives only -- the visuals live in nodspel/infiltrate-fx.js. Everything that goes wrong here
// ends in the same one-way alarm as a guard's radio (nodspel/stealth.js triggerAlarm).
import {traceTargets} from './physics.mjs?v=2.28.120';
import {angleDiff,angleTo} from './encounters.js?v=2.28.120';
import {doorSolids} from './round.js?v=2.28.120';
import {smokeBlocks} from './tools.js?v=2.28.120';
import {triggerAlarm,queueAlert,cutHangarSeal,stunGuard,guardUnaware} from './stealth.js?v=2.28.120';

export const GADGETS=Object.freeze({
  camRange:7,camHalfDeg:22,camFillS:1.2,camDecayPerS:.6,camSweepDeg:50,camPeriodMs:7000,
  laserOnMs:2000,laserOffMs:1500,laserWarnMs:400,laserR:.3,
  jackRange:9,jackCooldownMs:14000,camBlindMs:8000,laserJackMs:6000,guardStunMs:3500,
  hackMs:4000,hackReach:1.7,hackNoiseEveryMs:600,hackNoiseR:12,
});
const G=GADGETS,DEG=Math.PI/180,TAU=Math.PI*2;
// facing convention: direction = (sin f, cos f)
export const INFIL_CAMERAS=Object.freeze([
  {id:'cam-hall',name:'HALL CAMERA',x:7.3,z:-18.3,base:-45*DEG,phase:0},     // watches the Control door (LOUD)
  {id:'cam-ctrl',name:'CONTROL CAMERA',x:21.3,z:-9.7,base:-135*DEG,phase:.35}, // watches the Airlock corridor
  {id:'cam-air',name:'AIRLOCK CAMERA',x:20.3,z:-5.3,base:-45*DEG,phase:.7},   // watches the keycard gate
]);
export const INFIL_LASERS=Object.freeze([
  {id:'laser-duct-n',name:'DUCT LASER',a:{x:4.8,z:-6.6},b:{x:7.2,z:-6.6},cycle:true,phase:0},
  {id:'laser-duct-e',name:'DUCT LASER',a:{x:10,z:-4.2},b:{x:10,z:-1.8},cycle:true,phase:1750},
  {id:'laser-vault',name:'VAULT GRID',a:{x:14.4,z:-25.4},b:{x:21.6,z:-25.4},grid:true},
]);
export const JACK_ORDER=Object.freeze(['laser','camera','seal','door','guard']);

export function createGadgets(spec=null){
  const cams=spec?.cameras??INFIL_CAMERAS,las=spec?.lasers??INFIL_LASERS;
  return {
    cameras:cams.map(c=>({...c,facing:c.base,meter:0,blindUntil:0,seen:false})),
    lasers:las.map(l=>({...l,a:{...l.a},b:{...l.b},offUntil:0})),
    jackReadyAt:0,lastJack:null,hack:{progress:0,lastNoiseAt:-Infinity,active:false},prev:null,events:[],
  };
}
export function cameraFacing(c,now){return c.base+G.camSweepDeg*DEG*Math.sin(TAU*(now/G.camPeriodMs+c.phase));}
export function laserOn(l,now){
  if(now<l.offUntil)return false;
  if(!l.cycle)return true;
  return ((now+l.phase)%(G.laserOnMs+G.laserOffMs))<G.laserOnMs;
}
// ms until a cycling laser switches on (0 when on, Infinity when it never cycles)
export function laserWarn(l,now){
  if(!l.cycle||now<l.offUntil)return Infinity;
  const t=(now+l.phase)%(G.laserOnMs+G.laserOffMs);return t<G.laserOnMs?0:G.laserOnMs+G.laserOffMs-t;
}
function closestOnSeg(p,a,b){
  const vx=b.x-a.x,vz=b.z-a.z,l2=vx*vx+vz*vz||1,t=Math.max(0,Math.min(1,((p.x-a.x)*vx+(p.z-a.z)*vz)/l2));
  return {x:a.x+vx*t,z:a.z+vz*t};
}
const segDist=(p,a,b)=>{const c=closestOnSeg(p,a,b);return Math.hypot(p.x-c.x,p.z-c.z);};
function segCross(p,q,a,b){
  const o=(u,v,w)=>Math.sign((v.x-u.x)*(w.z-u.z)-(v.z-u.z)*(w.x-u.x));
  return o(p,q,a)!==o(p,q,b)&&o(a,b,p)!==o(a,b,q);
}
const losWalls=level=>[...level.walls,...doorSolids(level)];
export function cameraSees(c,player,obstacles,now,round){
  if(now<c.blindUntil)return false;
  if(round&&smokeBlocks(round,c,player,now))return false;
  const d=Math.hypot(player.x-c.x,player.z-c.z);if(d>G.camRange)return false;
  if(angleDiff(c.facing,angleTo(c,player))>G.camHalfDeg*DEG)return false;
  const hit=traceTargets(c,player,obstacles,[{...player,r:.35,kind:'player'}]);
  return hit?.kind==='player';
}

// ---- BIT JACK ----
// Nearest target in reach with a clear line, by priority laser > camera > door > guard.
// the point on the player's side of a door (doors long in x are crossed along z, doors long in z along x)
const doorSide=(d,p,k=.4)=>d.w<d.d?{x:d.x+(p.x>d.x?k:-k),z:d.z}:{x:d.x,z:d.z+(p.z>d.z?k:-k)};
export function jackTarget(round,g,player,now){
  const walls=losWalls(round.level),out={laser:null,camera:null,seal:null,door:null,guard:null},best={laser:Infinity,camera:Infinity,seal:Infinity,door:Infinity,guard:Infinity};
  const clear=p=>!traceTargets(player,p,walls,[]);
  const consider=(kind,obj,p,label)=>{const d=Math.hypot(p.x-player.x,p.z-player.z);if(d>G.jackRange||d>=best[kind]||!clear(p))return;best[kind]=d;out[kind]={kind,id:obj.id,obj,x:p.x,z:p.z,label};};
  for(const l of g.lasers)if(now>=l.offUntil){const p=closestOnSeg(player,l.a,l.b);consider('laser',l,p,l.name);}
  for(const c of g.cameras)if(now>=c.blindUntil)consider('camera',c,c,c.name);
  for(const d of round.level.doors??[]){
    if(d.infilVaultDoor&&d.locked)consider('door',d,doorSide(d,player),(d.infilName?d.infilName+' DOOR':'VAULT DOOR'));
    if(d.infilHangarSeal&&d.locked&&Math.hypot(d.x-player.x,d.z-player.z)<=2.4)consider('seal',d,doorSide(d,player),'HANGAR LOCK');
  }
  for(const e of round.level.enemies)if(e.stealth&&e.health>0&&guardUnaware(e)&&!['asleep','groggy'].includes(e.stealth.state))consider('guard',e,e,'GUARD');
  for(const k of JACK_ORDER)if(out[k])return out[k];
  return null;
}
export function tryJack(round,g,player,now){
  if(now<g.jackReadyAt)return {ok:false,reason:'cooldown',remainingMs:g.jackReadyAt-now};
  const t=jackTarget(round,g,player,now);if(!t)return {ok:false,reason:'no-target'};
  if(t.kind==='laser')t.obj.offUntil=now+G.laserJackMs;
  else if(t.kind==='camera'){t.obj.blindUntil=now+G.camBlindMs;t.obj.meter=0;}
  else if(t.kind==='door'){t.obj.locked=false;t.obj.openedAt=now;t.obj.openedBy='jack';g.events.push({type:'vault-open',by:'jack',at:now});}
  else if(t.kind==='seal'){const left=cutHangarSeal(round,round.stealth,now);g.events.push({type:'seal-cut',left,at:now});}
  else if(t.kind==='guard')stunGuard(t.obj,now,G.guardStunMs);
  g.jackReadyAt=now+G.jackCooldownMs;g.lastJack={kind:t.kind,id:t.id,x:t.x,z:t.z,at:now,label:t.label};
  g.events.push({type:'jack',kind:t.kind,id:t.id,at:now});
  return {ok:true,target:t};
}

// ---- step ----
// input: {moving,running}. Returns this step's gadget events; alarms go through stealth.triggerAlarm (st.events).
export function stepGadgets(round,g,st,player,now,dt,input={}){
  const ev=g.events.splice(0);
  if(round.over||round.pauseAt!=null){g.prev={x:player.x,z:player.z};return ev;}
  // cameras sit high on posts: walls and closed doors block them, crates don't
  const camObs=losWalls(round.level);
  for(const c of g.cameras){
    c.facing=cameraFacing(c,now);
    c.seen=!st.alarm&&cameraSees(c,player,camObs,now,round);
    if(c.seen){c.meter=Math.min(1,c.meter+dt/G.camFillS*(input.running?1.3:1));if(c.meter>=1&&triggerAlarm(round,st,'camera',now,player))ev.push({type:'camera-alarm',id:c.id,at:now});}
    else c.meter=Math.max(0,c.meter-G.camDecayPerS*dt);
  }
  // lasers: touching an active beam, or crossing it between two steps
  const prev=g.prev??player;
  if(!st.alarm)for(const l of g.lasers){
    if(!laserOn(l,now))continue;
    if(segDist(player,l.a,l.b)<G.laserR||segCross(prev,player,l.a,l.b)){
      if(triggerAlarm(round,st,'laser',now,player))ev.push({type:'laser-alarm',id:l.id,at:now});break;
    }
  }
  g.prev={x:player.x,z:player.z};
  // vault door hold-hack: stand still at the locked door; it is loud (a big ring every hackNoiseEveryMs)
  const door=round.level.doors?.find(d=>d.infilVaultDoor);g.hack.active=false;
  if(door?.locked){
    const dx=Math.max(0,Math.abs(player.x-door.x)-door.w/2),dz=Math.max(0,Math.abs(player.z-door.z)-door.d/2);
    if(Math.hypot(dx,dz)<=G.hackReach&&!input.moving){
      g.hack.active=true;g.hack.progress=Math.min(1,g.hack.progress+dt*1000/G.hackMs);
      if(now-g.hack.lastNoiseAt>=G.hackNoiseEveryMs){g.hack.lastNoiseAt=now;queueAlert(st,{x:door.x,z:door.z},now,'hack');}
      if(g.hack.progress>=1){door.locked=false;door.openedAt=now;door.openedBy='hack';ev.push({type:'vault-open',by:'hack',at:now});}
    }
  }
  return ev;
}
