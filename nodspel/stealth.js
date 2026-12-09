// PRB-14 INFILTRATE stealth brain (pure: no DOM, no three). Owns every guard tagged `stealth` on the
// infiltrate floor: patrol -> suspicious -> alert (radio) -> search -> return, the
// powered-down sleeper, takedowns and the one-way alarm (60 s hangar lockdown, bulkheads, reinforcements).
// combat.js still does the shooting for a guard while `aggro` is true; this module decides when that is.
// Detection is Commandos-style vision cones only. Shots (and a loud vault hack) alert guards who can see
// the source, or who stand within a small fixed radius -- no noise rings, no per-frame ring cost.
import {RULES} from './levels.js?v=2.28.113';
import {movePlayer,traceTargets} from './physics.mjs?v=2.28.113';
import {angleDiff,angleTo,turnToward,inSightCone} from './encounters.js?v=2.28.113';
import {detectionMultiplier} from './stakes.js?v=2.28.113';
import {doorSolids} from './round.js?v=2.28.113';
import {smokeBlocks} from './tools.js?v=2.28.113';
import {infilGuidePath,infilAreaAt,INFIL_KEY} from './infiltrate-level.js?v=2.28.113';

export const STEALTH=Object.freeze({
  coneRange:5,coneHalfDeg:38,bumpRadius:.9,
  fillNearS:.8,fillFarS:1.2,decayPerS:.45,           // seconds to fill the meter at 0 m / at full range
  sneakMul:.75,runMul:1.35,searchConeMul:1.25,
  alertSightRange:8,lostSightMs:3000,radioMs:2500,combatSightRange:7.5,
  investigateLookMs:3200,searchLookMs:7000,suspiciousStopS:.35,
  walkSpeed:1.1,investigateSpeed:1.6,searchSpeed:2.0,huntSpeed:2.4,turnRadPerS:4,
  patrolPauseMs:2000,patrolLookDeg:28,
  shotNearR:3.2,hackNearR:5,
  bodySuspicion:.6,
  takedownReach:1.15,takedownMs:900,
  // Reinforcements: 5 guards in three small, staggered waves, each announced warnMs ahead with where it arrives from.
  // Hangar seals at lockdownMs, stays shut sealMs, JACK on the sealed door cuts jackCutMs.
  alarm:Object.freeze({lockdownMs:60000,sealMs:30000,jackCutMs:10000,waves:Object.freeze([Object.freeze({at:14000,count:2}),Object.freeze({at:42000,count:2}),Object.freeze({at:60000,count:1})]),warnMs:3500,staggerMs:1700}),
  sleeperGroggyMs:1400,
  // Looting a protected room (level.infilProtected) always sends a hunt wave, alarm or not: bigger and tighter
  // than a reinforcement wave, spawning in the room corner farthest from you, tracking you live.
  hunt:Object.freeze({warnMs:1200,staggerMs:450,count:3}),
});
const S=STEALTH,DEG=Math.PI/180;
const AWARE=new Set(['alert','hunt']);
export const isStealthGuard=e=>!!e?.stealth;
export const guardUnaware=e=>!!e?.stealth&&!AWARE.has(e.stealth.state);

export function createStealth(level,now=0){
  const RS=level.infil?.respawn;
  for(const e of level.enemies)if(e.infilGuard){
    // levels 2+: downed guards in the listed areas are rebuilt from this template (stepRespawn)
    const home=RS&&!e.infilSleeper&&RS.areas.includes(e.infilRoom)?{...e,route:(e.route??[{x:e.x,z:e.z}]).map(p=>({...p}))}:null;
    initGuard(e,now);if(home){delete home.stealth;e.home=home;}
  }
  return {respawnSerial:0,status:'calm',alarm:null,events:[],pendingAlerts:[],takedown:null,spawnSerial:0,maxSuspicion:0,bodiesSeen:new Set()};
}
function initGuard(e,now){
  const route=(e.route??[{x:e.x,z:e.z}]).map(p=>({...p}));
  e.route=route;e.patrol=null;
  e.stealth={state:e.infilSleeper?'asleep':'patrol',sus:0,i:route.length>1?1:0,lastKnown:null,since:now,until:0,radioAt:null,
    path:null,pathGoal:null,lookBase:e.facing??0,lastSeenAt:-Infinity,heardAt:-Infinity,hitSerial:e.hitSerial??0};
}
function setState(e,state,now,extra={}){const s=e.stealth;s.state=state;s.since=now;s.path=null;s.pathGoal=null;Object.assign(s,extra);}

// ---- geometry ----
export function stealthObstacles(level){return [...level.walls,...level.boxes,...doorSolids(level)];}
function seesPoint(e,p,obstacles){
  const hit=traceTargets(e,p,obstacles,[{...p,r:.35,kind:'player'}]);
  return hit?.kind==='player';
}
// Guard vision of the player this tick: in the cone (or bumped into) with a clear line.
const noRadio=(round,st)=>!!st.alarm||round?.level?.infil?.style==='combat';
export function guardSees(e,player,obstacles,round){
  const s=e.stealth;if(!s||s.state==='asleep'||s.state==='groggy'||!(e.health>0))return false;
  const d=Math.hypot(player.x-e.x,player.z-e.z);
  const range=coneRangeOf(e,round);
  if(AWARE.has(s.state)){if(d>S.alertSightRange||smokeBlocks(round,e,player))return false;return seesPoint(e,player,obstacles);}
  // ?style=combat (levels 2-3): no cones. Anyone with a clear line within combatSightRange simply sees you, all round
  const inView=round?.level?.infil?.style==='combat'?d<=S.combatSightRange:inSightCone(e,player,range,S.coneHalfDeg)||d<=S.bumpRadius;
  return inView&&!smokeBlocks(round,e,player)&&seesPoint(e,player,obstacles);
}
export function coneRangeOf(e,round){
  const s=e.stealth,wide=s&&(s.state==='search'||round?.stealth?.alarm)?S.searchConeMul:1;
  return S.coneRange*wide*(e.coneMul??1);
}
// Seconds-to-fill scales linearly from fillNearS (touching) to fillFarS (cone edge).
export function suspicionRate(d,range,{moving=false,running=false,bag=1}={}){
  const f=Math.max(0,Math.min(1,d/Math.max(.01,range)));
  const seconds=S.fillNearS+(S.fillFarS-S.fillNearS)*f;
  const move=running?S.runMul:moving?1:S.sneakMul; // standing still or sneaking is harder to read
  return move*bag/seconds;
}

// ---- shots / loud hacks (no rings) ----
// Queue a tell at `origin`. Processed in stepStealth: guards who can see the point, or who stand
// within `radius`, notice it. The sleeper only wakes when the tell is inside the radius (it has no sight).
// radius: how far the sound carries through walls (silenced pistol ~1.4 m, MP ~9 m, knife 1 m); default by kind.
export function queueAlert(st,origin,now,kind='shot',radius){
  (st.pendingAlerts??=[]).push({x:origin.x,z:origin.z,kind,at:now,radius});
}
export function alertFromPoint(round,st,origin,now,{kind='shot',player=origin,radius,obstacles}={}){
  const obs=obstacles??stealthObstacles(round.level);
  const R=radius??(kind==='hack'?S.hackNearR:S.shotNearR);
  for(const e of round.level.enemies){
    const s=e.stealth;if(!s||!(e.health>0))continue;
    const d=Math.hypot(e.x-origin.x,e.z-origin.z);
    const range=coneRangeOf(e,round);
    const inCone=inSightCone(e,origin,range,S.coneHalfDeg)&&!smokeBlocks(round,e,origin,now)&&seesPoint(e,origin,obs);
    const near=d<=R;
    if(!inCone&&!near)continue;
    if(s.state==='asleep'){if(near){wake(e,now,origin);st.events.push({type:'woke',id:e.id,kind,at:now});}continue;}
    if(s.state==='groggy')continue;
    s.lastKnown={x:player.x,z:player.z};s.lastSeenAt=now;
    if(AWARE.has(s.state))continue;
    setState(e,'alert',now,{sus:1,lastKnown:{x:player.x,z:player.z},lastSeenAt:now,radioAt:noRadio(round,st)?null:now+S.radioMs});
    e.aggro=true;e.attackWakeAt=now;e.spawnedAt=-Infinity;
    st.events.push({type:'alert',id:e.id,kind,at:now});
  }
}
export function fmtClock(ms){const s=Math.max(0,Math.ceil(ms/1000));return Math.floor(s/60)+':'+String(s%60).padStart(2,'0');}
// Hangar seal: 'open' | 'sealing' (still walkable, counting down to the close) | 'sealed' | 'reopened'.
export function hangarSealState(round,now=round?.gameNow??0){
  const a=round?.stealth?.alarm,door=round?.level?.doors?.find(d=>d.infilHangarSeal);
  if(!a||round?.level?.infil?.lockdown===false)return {phase:'open',left:0,door,text:''};
  if(a.sealed){const left=Math.max(0,(a.reopenAt??now)-now);return {phase:'sealed',left,door,text:'OPENS IN '+fmtClock(left)};}
  if(a.reopenAt!=null)return {phase:'reopened',left:0,door,text:'OPEN'};
  const left=Math.max(0,a.lockdownAt-now);return {phase:'sealing',left,door,text:'SEALS IN '+fmtClock(left)};
}

// ---- movement ----
function walkTo(e,goal,speed,dt,obstacles,floors,others){
  const s=e.stealth;
  if(!s.path||!s.pathGoal||Math.hypot(s.pathGoal.x-goal.x,s.pathGoal.z-goal.z)>.6){s.path=infilGuidePath({x:e.x,z:e.z},goal).slice(1);s.pathGoal={x:goal.x,z:goal.z};}
  while(s.path.length>1&&Math.hypot(s.path[0].x-e.x,s.path[0].z-e.z)<.35)s.path.shift();
  const wp=s.path[0]??goal,dx=wp.x-e.x,dz=wp.z-e.z,d=Math.hypot(dx,dz);
  if(d<.15&&s.path.length<=1)return true;
  const heading=Math.atan2(dx,dz);e.facing=turnToward(e.facing??heading,heading,S.turnRadPerS*dt);
  if(angleDiff(e.facing,heading)>.6)return false;
  const step=Math.min(d,speed*dt),blockers=[...obstacles,...others];
  const next=movePlayer(e,{x:dx/d*step,z:dz/d*step},blockers,floors,.45);
  if(Math.hypot(next.x-e.x,next.z-e.z)<step*.2){s.stuck=(s.stuck??0)+dt;if(s.stuck>1.2){s.stuck=0;s.path.shift();}}else s.stuck=0;
  e.x=next.x;e.z=next.z;return false;
}
function look(e,now,dt,ampDeg=60){const s=e.stealth,t=(now-s.since)/1000;e.facing=turnToward(e.facing??0,s.lookBase+Math.sin(t*1.6)*ampDeg*DEG,S.turnRadPerS*dt);}

// ---- alarm ----
export function triggerAlarm(round,st,reason,now,player){
  if(st.alarm)return false;
  st.alarm={at:now,reason,lockdownAt:now+S.alarm.lockdownMs,sealed:false,reopenAt:null,waves:0,warned:0,incoming:null,queue:[]};
  st.status='alarm';st.events.push({type:'alarm',reason,at:now});
  const lastKnown={x:player.x,z:player.z};
  for(const e of round.level.enemies){
    if(!e.stealth||!(e.health>0))continue;
    if(e.stealth.state==='asleep')wake(e,now,lastKnown);
    else if(!AWARE.has(e.stealth.state))setState(e,'search',now,{lastKnown,sus:Math.max(e.stealth.sus,.8)});
  }
  sealBulkheads(round,st,player);
  return true;
}
// Bulkheads seal dead-end rooms the player is NOT in and no longer needs (Barracks only once the card is out).
export function sealBulkheads(round,st,player){
  const here=infilAreaAt(player),changed=[];
  const cardTaken=!!round.keys?.includes(INFIL_KEY)||!round.level.lootBoxes.some(b=>b.infilCard&&!b.collected);
  for(const d of round.level.doors??[]){
    if(!d.infilBulkhead||d.locked)continue;
    const room=d.infilBulkhead,corridor=`c-${room}`;
    if(here===room||here===corridor)continue;
    if(d.infilKeyDoor){const kd=round.level.doors.find(x=>x.id===d.infilKeyDoor);if(!kd||!kd.locked)continue;} // opened colour rooms stay open
    if(round.level.infil?.style==='combat')continue;
    if(room==='barracks'&&!cardTaken)continue;
    d.locked=true;d.sealedAt=round.gameNow??0;changed.push(d.id);
  }
  if(changed.length)st.events.push({type:'bulkheads',ids:changed});
  return changed;
}
const SPAWNS=[{x:-2,z:1,area:'dock',name:'THE DOCK'},{x:-6,z:-14,area:'hall',name:'THE HALL'},{x:20.5,z:-12,area:'control',name:'CONTROL'},{x:-2,z:-30,area:'barracks',name:'BARRACKS'}];
// Where the next reinforcements come in: the farthest open entrance with a clear line to the player, never a sealed room.
export function reinforcementBase(round,player){
  const obstacles=stealthObstacles(round.level);
  const open=p=>!(round.level.doors??[]).some(d=>d.infilBulkhead===p.area&&d.locked);
  const far=(round.level.infil?.spawns??SPAWNS).filter(p=>open(p)&&Math.hypot(p.x-player.x,p.z-player.z)>=10&&infilAreaAt(player)!==p.area)
    .sort((a,b)=>Math.hypot(b.x-player.x,b.z-player.z)-Math.hypot(a.x-player.x,a.z-player.z));
  return far.find(p=>traceTargets(player,p,obstacles,[]))??far[0]??null;
}
export function reinforcementSpawns(round,player,count=1){
  const base=reinforcementBase(round,player);
  if(!base)return [];
  const out=[];for(let i=0;i<count;i++)out.push({x:base.x+(i-1)*1.1,z:base.z+(i%2)*.8});
  return out;
}
// One guard at a time, walking to where the player was when it arrived (not live tracking) -- they search, then hunt.
function spawnOne(round,st,base,idx,player,now){
  const P=RULES.encounters.patrol;
  const id=`infil-rf-${++st.spawnSerial}`;
  const e={id,kind:'enemy',type:'grunt',encounter:'patrol',x:base.x+(idx-.5)*1.1,z:base.z+(idx%2)*.8,r:.48,health:P.health,speed:1,rangeMul:1,cooldownMul:1,standoff:3.5,
    facing:0,windupMs:P.windupMs,aggro:false,active:true,depthArea:1,infilGuard:true,infilReinforcement:true,spawnedAt:now,graceMs:900,route:[{x:base.x,z:base.z}]};
  initGuard(e,now);setState(e,'search',now,{lastKnown:{x:player.x,z:player.z},sus:.9});
  round.level.enemies.push(e);
  st.events.push({type:'reinforcements',enemies:[e],area:base.area,at:now});
  return e;
}
function stepAlarm(round,st,player,now){
  const a=st.alarm;if(!a)return;
  const elapsed=now-a.at,W=S.alarm.waves;
  // warn first: the base is picked now and shown on the floor + in a toast for warnMs before anyone arrives
  while(a.warned<W.length&&elapsed>=W[a.warned].at-S.alarm.warnMs){
    const w=W[a.warned],base=reinforcementBase(round,player);a.warned++;
    if(!base){a.waves++;continue;}
    a.incoming={x:base.x,z:base.z,area:base.area,name:base.name,warnAt:now,spawnAt:a.at+w.at,count:w.count,base};
    st.events.push({type:'rf-warning',area:base.area,name:base.name,x:base.x,z:base.z,spawnAt:a.at+w.at,count:w.count,at:now});
  }
  if(a.incoming&&!a.incoming.spawned&&now>=a.incoming.spawnAt){
    const inc=a.incoming;a.waves++;
    for(let i=0;i<inc.count;i++)a.queue.push({at:now+i*S.alarm.staggerMs,base:inc.base,idx:i});
    a.incoming.endAt=now+(inc.count-1)*S.alarm.staggerMs;a.incoming.spawned=true;
  }
  while(a.queue.length&&now>=a.queue[0].at){const q=a.queue.shift();spawnOne(round,st,q.base,q.idx,player,now);}
  if(a.incoming?.spawned&&!a.queue.length)a.incoming=null;
  // Lockdown: the hangar door seals for sealMs, then reopens (JACK on the door can cut jackCutMs). Loot is kept.
  if(round.level.infil?.lockdown!==false&&!a.sealed&&a.reopenAt==null&&now>=a.lockdownAt){
    a.sealed=true;a.reopenAt=now+S.alarm.sealMs;
    if(round.depth)round.depth.extractOpen=false;
    const door=round.level.doors.find(d=>d.infilHangarSeal);if(door){door.locked=true;door.sealedAt=now;}
    st.events.push({type:'sealed',at:now});
  }else if(a.sealed&&now>=a.reopenAt)reopenHangar(round,st,now);
}
function reopenHangar(round,st,now){
  const a=st.alarm;if(!a?.sealed)return false;
  a.sealed=false;if(round.depth)round.depth.extractOpen=true;
  const door=round.level.doors.find(d=>d.infilHangarSeal);if(door){door.locked=false;door.openedAt=now;door.openedBy='timer';}
  st.events.push({type:'reopened',at:now});return true;
}
// ---- respawn (levels 2+): a downed guard is rebuilt at its post RS.ms later, warned RS.warnMs ahead, never in your face ----
function stepRespawn(round,st,player,now){
  const RS=round.level.infil?.respawn;if(!RS)return;
  const list=round.level.enemies;
  for(let i=0,n=list.length;i<n;i++){
    const e=list[i];if(!e.home||e.health>0||e.rebuilt)continue;
    if(e.rebuildAt==null){e.rebuildAt=(e.stealth?.state==='dead'?e.stealth.since:now)+RS.ms;e.rebuildWarned=false;}
    const h=e.home,p0=h.route[0];
    if(!e.rebuildWarned&&now>=e.rebuildAt-RS.warnMs){e.rebuildWarned=true;st.events.push({type:'respawn-warning',id:e.id,room:h.infilRoom,x:p0.x,z:p0.z,spawnAt:e.rebuildAt,at:now});}
    if(now<e.rebuildAt)continue;
    if(Math.hypot(p0.x-player.x,p0.z-player.z)<RS.nearM){e.rebuildAt=now+1500;continue;}
    e.rebuilt=true;
    const ng={...h,route:h.route.map(p=>({...p})),id:`${h.id}~${++st.respawnSerial}`,x:p0.x,z:p0.z,health:h.health,aggro:false,windupAt:null,attackPhase:null,active:true,spawnedAt:now,graceMs:900,home:h};
    initGuard(ng,now);list.push(ng);
    st.events.push({type:'respawned',enemies:[ng],room:h.infilRoom,at:now});
  }
}
// ---- hunt wave: looting a protected room ----
// Fires once per room, the first time any of its loot (box.infilProtected===room.id) is picked up.
export function huntSpawnPoint(room,player){
  let best=null,bd=-1;
  for(const p of room.spawns??[]){const d=Math.hypot(p.x-player.x,p.z-player.z);if(d>bd){bd=d;best=p;}}
  return best;
}
function stepHuntWave(round,st,player,now){
  const rooms=round.level.infilProtected;if(!rooms?.length)return;
  st.hunts??={};
  for(const room of rooms){
    let h=st.hunts[room.id];
    if(!h){
      if(!round.level.lootBoxes.some(b=>b.collected&&b.infilProtected===room.id))continue;
      const at=huntSpawnPoint(room,player)??{x:room.x??player.x,z:room.z??player.z};
      const count=room.count??S.hunt.count;
      h=st.hunts[room.id]={room:room.id,warnAt:now,spawnAt:now+S.hunt.warnMs,x:at.x,z:at.z,count,spawned:0};
      st.events.push({type:'hunt-warning',room:room.id,name:room.name??room.id,x:at.x,z:at.z,count,spawnAt:h.spawnAt,at:now});
    }
    while(h.spawned<h.count&&now>=h.spawnAt+h.spawned*S.hunt.staggerMs){
      const idx=h.spawned++,P=RULES.encounters.patrol;
      const e={id:`infil-hunt-${++st.spawnSerial}`,kind:'enemy',type:'grunt',encounter:'patrol',x:h.x+((idx%3)-1)*.7,z:h.z+(idx%2)*.6,r:.48,health:P.health,speed:1,rangeMul:1,cooldownMul:1,standoff:3.5,
        facing:Math.atan2(player.x-h.x,player.z-h.z),windupMs:P.windupMs,aggro:false,active:true,depthArea:1,infilGuard:true,infilReinforcement:true,infilHunter:true,spawnedAt:now,graceMs:900,route:[{x:h.x,z:h.z}]};
      initGuard(e,now);setState(e,'hunt',now,{lastKnown:{x:player.x,z:player.z},sus:.9,nextTrack:now+1500});
      round.level.enemies.push(e);
      st.events.push({type:'hunters',room:h.room,enemies:[e],at:now});
    }
  }
}
// JACK the sealed hangar door: shave jackCutMs off the remaining lock (does not open it outright unless time hits 0).
export function cutHangarSeal(round,st,now,ms=S.alarm.jackCutMs){
  const a=st?.alarm;if(!a?.sealed||a.reopenAt==null)return 0;
  a.reopenAt=Math.max(now,a.reopenAt-ms);a.jackCut=(a.jackCut??0)+ms;
  st.events.push({type:'seal-cut',ms,left:Math.max(0,a.reopenAt-now),at:now});
  if(now>=a.reopenAt)reopenHangar(round,st,now);
  return Math.max(0,a.reopenAt-now);
}

// BIT JACK on a guard: a short reboot (shown as groggy "?"); it then walks back to its route.
export function stunGuard(e,now,ms){if(!e?.stealth||!(e.health>0))return false;setState(e,'groggy',now,{until:now+ms,lastKnown:null});e.aggro=false;return true;}
function wake(e,now,toward){setState(e,'groggy',now,{until:now+S.sleeperGroggyMs,lastKnown:toward?{...toward}:null});e.infilAwake=true;}

// ---- takedown (silent KO from behind an unaware guard; the hold ring lives in infiltrate-fx.js) ----
export function takedownCandidate(round,player){
  let best=null,bd=Infinity;
  for(const e of round.level.enemies){
    const s=e.stealth;if(!s||!(e.health>0)||AWARE.has(s.state))continue;
    const d=Math.hypot(e.x-player.x,e.z-player.z);if(d>S.takedownReach||d>=bd)continue;
    const asleep=s.state==='asleep'||s.state==='groggy';
    // behind = player more than 100 deg off the guard's facing
    if(!asleep&&angleDiff(e.facing??0,angleTo(e,player))<100*DEG)continue;
    best=e;bd=d;
  }
  return best;
}

// ---- main step ----
// input: {moving,running,dashing}. Returns the events array for this step (also kept on st.events until read).
export function stepStealth(round,st,player,now,dt,input={},obstacles=stealthObstacles(round.level)){
  st.events=[];
  if(round.over||round.pauseAt!=null)return st.events;
  const enemies=round.level.enemies,floors=round.level.floors;
  const bag=detectionMultiplier(round),moving=!!input.moving,running=!!input.running;
  const pending=st.pendingAlerts??[];st.pendingAlerts=[];
  if(pending.length){const obs=obstacles;for(const n of pending)alertFromPoint(round,st,n,n.at,{kind:n.kind,player,obstacles:obs,radius:n.radius});}
  let maxSus=0,anyAlert=false,anySearch=false;
  const others=e=>enemies.filter(o=>o!==e&&o.health>0&&o.active!==false).map(o=>({x:o.x,z:o.z,w:.8,d:.8}));
  for(const e of enemies){
    const s=e.stealth;if(!s)continue;
    if(!(e.health>0)){if(s.state!=='dead'){setState(e,'dead',now);e.aggro=false;}continue;}
    // hit or near-missed while not alert -> straight to alert (hitEnemy/alertEnemy set aggro)
    if(((e.hitSerial??0)!==s.hitSerial||(e.aggro&&!AWARE.has(s.state)))&&s.state!=='alert'){
      s.hitSerial=e.hitSerial??0;if(s.state==='asleep'||s.state==='groggy')e.infilAwake=true;
      setState(e,'alert',now,{sus:1,lastKnown:{x:player.x,z:player.z},lastSeenAt:now,radioAt:noRadio(round,st)?null:now+S.radioMs});
      st.events.push({type:'alert',id:e.id,at:now});
    }
    s.hitSerial=e.hitSerial??0;
    if(s.state==='asleep'){e.aggro=false;continue;}
    if(s.state==='groggy'){e.aggro=false;if(now>=s.until)setState(e,s.lastKnown?'investigate':'return',now,{lastKnown:s.lastKnown,sus:Math.max(s.sus,.3)});continue;}
    // sight
    const range=coneRangeOf(e,round),seen=guardSees(e,player,obstacles,round),d=Math.hypot(player.x-e.x,player.z-e.z);
    if(seen){s.lastSeenAt=now;s.lastKnown={x:player.x,z:player.z};}
    // bodies: a guard that sees a fallen colleague gets suspicious and checks it once
    if(!AWARE.has(s.state)&&s.state!=='investigate')for(const b of enemies){
      if(b===e||!b.stealth||b.health>0||st.bodiesSeen.has(`${e.id}>${b.id}`))continue;
      if(!inSightCone(e,b,range,S.coneHalfDeg)||traceTargets(e,b,obstacles,[])) continue;
      st.bodiesSeen.add(`${e.id}>${b.id}`);s.sus=Math.min(.95,s.sus+S.bodySuspicion);
      setState(e,'investigate',now,{lastKnown:{x:b.x,z:b.z},sus:s.sus});st.events.push({type:'body',id:e.id,at:now});break;
    }
    if(!AWARE.has(s.state)){
      if(seen){
        s.sus+=round.level.infil?.style==='combat'?1:suspicionRate(d,range,{moving,running,bag})*dt*(s.state==='search'||s.state==='investigate'?1.3:1);
        if(s.sus>=1){
          setState(e,'alert',now,{sus:1,lastKnown:{x:player.x,z:player.z},lastSeenAt:now,radioAt:noRadio(round,st)?null:now+S.radioMs});
          e.aggro=true;e.attackWakeAt=now;e.spawnedAt=-Infinity;st.events.push({type:'alert',id:e.id,at:now});
        }else if(s.state==='patrol'||s.state==='return'){setState(e,'suspicious',now,{sus:s.sus,lastKnown:{x:player.x,z:player.z}});}
      }else s.sus=Math.max(0,s.sus-S.decayPerS*dt*(s.state==='suspicious'?.6:1));
    }
    // BIT distract / decoy (combat.js walks a lured guard): follow up by checking the lure point afterwards.
    if(e.lureTarget&&now<(e.lureUntil??0)){if(!AWARE.has(s.state)){s.lureSeen=true;s.lastKnown={x:e.lureTarget.x,z:e.lureTarget.z};}continue;}
    if(s.lureSeen){s.lureSeen=false;if(!AWARE.has(s.state))setState(e,'investigate',now,{lastKnown:s.lastKnown,sus:Math.max(s.sus,.3)});}
    const others_=others(e);
    switch(s.state){
      case 'patrol':{
        e.aggro=false;
        const goal=e.route[s.i%e.route.length];
        if(e.route.length<2){e.facing=turnToward(e.facing??0,e.postFacing??e.facing??0,S.turnRadPerS*dt);break;}
        if(now<s.until){look(e,now,dt,S.patrolLookDeg);break;}
        if(walkTo(e,goal,S.walkSpeed,dt,obstacles,floors,others_)){s.i=(s.i+1)%e.route.length;s.until=now+S.patrolPauseMs;s.lookBase=e.facing??0;s.path=null;}
        break;}
      case 'suspicious':{
        e.aggro=false;
        if(s.lastKnown)e.facing=turnToward(e.facing??0,angleTo(e,s.lastKnown),S.turnRadPerS*dt);
        if(s.sus<=0)setState(e,'return',now);
        else if(!seen&&now-s.lastSeenAt>900&&s.sus>.25)setState(e,'investigate',now,{lastKnown:s.lastKnown,sus:s.sus});
        break;}
      case 'investigate':{
        e.aggro=false;
        if(!s.arrived){if(walkTo(e,s.lastKnown,S.investigateSpeed,dt,obstacles,floors,others_)||now-s.since>12000){s.arrived=now;s.lookBase=e.facing??0;s.since=now;}}
        else{look(e,now,dt);if(now-s.arrived>S.investigateLookMs){s.arrived=null;setState(e,'return',now,{sus:Math.min(s.sus,.2)});}}
        break;}
      case 'alert':{
        e.aggro=true;
        if(s.radioAt!=null&&now>=s.radioAt){s.radioAt=null;triggerAlarm(round,st,'radio',now,player);st.events.push({type:'radioed',id:e.id,at:now});}
        if(!seen&&now-s.lastSeenAt>S.lostSightMs){e.aggro=false;e.windupAt=null;e.attackPhase=null;setState(e,st.alarm?'hunt':'search',now,{lastKnown:s.lastKnown,sus:.9,radioAt:s.radioAt});}
        break;}
      case 'hunt':{
        // alarm reinforcements (and alert guards once the alarm is up) track the player's real position
        e.aggro=false;
        if(seen&&d<=S.alertSightRange){setState(e,'alert',now,{sus:1,lastKnown:{x:player.x,z:player.z},lastSeenAt:now,radioAt:null});e.aggro=true;e.attackWakeAt=now;e.spawnedAt=-Infinity;break;}
        if(!s.nextTrack||now>=s.nextTrack){s.nextTrack=now+1500;s.lastKnown={x:player.x,z:player.z};}
        walkTo(e,s.lastKnown,S.huntSpeed,dt,obstacles,floors,others_);
        break;}
      case 'search':{
        e.aggro=false;
        if(!s.arrived){if(walkTo(e,s.lastKnown??e,S.searchSpeed,dt,obstacles,floors,others_)||now-s.since>15000){s.arrived=now;s.lookBase=e.facing??0;s.since=now;}}
        else{look(e,now,dt);if(now-s.arrived>S.searchLookMs){s.arrived=null;if(st.alarm)setState(e,'hunt',now,{lastKnown:{x:player.x,z:player.z}});else setState(e,'return',now,{sus:.15});}}
        break;}
      case 'return':{
        e.aggro=false;
        let bi=0,bd=Infinity;e.route.forEach((p,i)=>{const dd=Math.hypot(p.x-e.x,p.z-e.z);if(dd<bd){bd=dd;bi=i;}});
        if(walkTo(e,e.route[bi],S.walkSpeed,dt,obstacles,floors,others_)){s.i=(bi+1)%e.route.length;setState(e,'patrol',now,{sus:s.sus,i:s.i});}
        break;}
    }
    if(s.state==='alert')anyAlert=true;
    if(s.state==='search'||s.state==='investigate'||s.state==='hunt')anySearch=true;
    if(!AWARE.has(s.state))maxSus=Math.max(maxSus,s.sus);else maxSus=1;
  }
  st.maxSuspicion=maxSus;
  stepHuntWave(round,st,player,now);
  stepRespawn(round,st,player,now);
  stepAlarm(round,st,player,now);
  st.status=st.alarm?'alarm':anyAlert?'alert':anySearch?'search':'calm';
  return st.events;
}
