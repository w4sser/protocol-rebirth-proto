// PRB-14 INFILTRATE stealth brain (pure: no DOM, no three). Owns every guard tagged `stealth` on the
// infiltrate floor: patrol -> suspicious -> alert (radio) -> search -> return, noise investigation, the
// powered-down sleeper, takedowns and the one-way alarm (60 s hangar lockdown, bulkheads, reinforcements).
// combat.js still does the shooting for a guard while `aggro` is true; this module decides when that is.
// Noise is VISUAL: every noise is a ring on the floor sized to its radius (most phone players play muted).
import {RULES} from './levels.js?v=2.28.97';
import {movePlayer,traceTargets} from './physics.mjs?v=2.28.97';
import {angleDiff,angleTo,turnToward,inSightCone} from './encounters.js?v=2.28.97';
import {detectionMultiplier} from './stakes.js?v=2.28.97';
import {doorSolids} from './round.js?v=2.28.97';
import {infilGuidePath,infilAreaAt,INFIL_KEY} from './infiltrate-level.js?v=2.28.97';

export const STEALTH=Object.freeze({
  coneRange:6,coneHalfDeg:38,bumpRadius:.9,
  fillNearS:.8,fillFarS:2.2,decayPerS:.45,           // seconds to fill the meter at 0 m / at full range
  sneakMul:.75,runMul:1.35,searchConeMul:1.25,
  alertSightRange:9,lostSightMs:3000,radioMs:2500,
  investigateLookMs:3200,searchLookMs:7000,suspiciousStopS:.35,
  walkSpeed:1.1,investigateSpeed:1.6,searchSpeed:2.0,huntSpeed:2.4,turnRadPerS:4,
  noise:Object.freeze({shot:12,run:3.5,dash:5,takedown:1.8}),noiseWallMul:.5,noiseShowMs:1300,runNoiseEveryMs:420,
  noiseSuspicion:.3,bodySuspicion:.6,
  takedownReach:1.15,takedownMs:900,
  // Reinforcements: 5 guards in three small, staggered waves (was 9), each announced warnMs ahead with where it arrives from.
  alarm:Object.freeze({lockdownMs:60000,sealMs:30000,waves:Object.freeze([Object.freeze({at:14000,count:2}),Object.freeze({at:42000,count:2}),Object.freeze({at:60000,count:1})]),warnMs:3500,staggerMs:1700}),
  sleeperGroggyMs:1400,
});
const S=STEALTH,DEG=Math.PI/180;
const AWARE=new Set(['alert','hunt']);
export const isStealthGuard=e=>!!e?.stealth;
export const guardUnaware=e=>!!e?.stealth&&!AWARE.has(e.stealth.state);

export function createStealth(level,now=0){
  for(const e of level.enemies)if(e.infilGuard)initGuard(e,now);
  return {status:'calm',noises:[],alarm:null,events:[],lastRunNoiseAt:-Infinity,takedown:null,spawnSerial:0,maxSuspicion:0,bodiesSeen:new Set()};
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
export function guardSees(e,player,obstacles,round){
  const s=e.stealth;if(!s||s.state==='asleep'||s.state==='groggy'||!(e.health>0))return false;
  const d=Math.hypot(player.x-e.x,player.z-e.z);
  const range=coneRangeOf(e,round);
  if(AWARE.has(s.state)){if(d>S.alertSightRange)return false;return seesPoint(e,player,obstacles);}
  const inView=inSightCone(e,player,range,S.coneHalfDeg)||d<=S.bumpRadius;
  return inView&&seesPoint(e,player,obstacles);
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

// ---- noise ----
// A noise reaches a guard within its radius; through a wall (no clear line) only within radius*noiseWallMul.
export function emitNoise(st,x,z,kind,now,radius=S.noise[kind]){
  const n={x,z,r:radius,kind,at:now};st.noises.push(n);
  if(st.noises.length>24)st.noises.splice(0,st.noises.length-24);
  st.pendingNoises??=[];st.pendingNoises.push(n);
  return n;
}
export function hears(e,n,obstacles){
  const d=Math.hypot(e.x-n.x,e.z-n.z);if(d>n.r)return false;
  if(d<=n.r*S.noiseWallMul)return true;
  return !traceTargets(n,e,obstacles,[]);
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
function look(e,now,dt){const s=e.stealth,t=(now-s.since)/1000;e.facing=turnToward(e.facing??0,s.lookBase+Math.sin(t*1.6)*60*DEG,S.turnRadPerS*dt);}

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
  const far=SPAWNS.filter(p=>open(p)&&Math.hypot(p.x-player.x,p.z-player.z)>=10&&infilAreaAt(player)!==p.area)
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
  // Lockdown: the hangar seals for sealMs, then reopens. The alarm never takes the player's loot.
  if(!a.sealed&&a.reopenAt==null&&now>=a.lockdownAt){
    a.sealed=true;a.reopenAt=now+S.alarm.sealMs;
    if(round.depth)round.depth.extractOpen=false;
    st.events.push({type:'sealed',at:now});
  }else if(a.sealed&&now>=a.reopenAt){
    a.sealed=false;if(round.depth)round.depth.extractOpen=true;st.events.push({type:'reopened',at:now});
  }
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
  // player noises (visual rings)
  if(input.running&&now-st.lastRunNoiseAt>=S.runNoiseEveryMs){st.lastRunNoiseAt=now;emitNoise(st,player.x,player.z,'run',now);}
  if(input.dashStarted)emitNoise(st,player.x,player.z,'dash',now);
  const noises=st.pendingNoises??[];st.pendingNoises=[];
  // sound is muffled by walls and closed doors only; crates and low cover don't stop a gunshot
  const soundWalls=noises.length?[...round.level.walls,...doorSolids(round.level)]:null;
  const bag=detectionMultiplier(round),moving=!!input.moving,running=!!input.running;
  let maxSus=0,anyAlert=false,anySearch=false;
  const others=e=>enemies.filter(o=>o!==e&&o.health>0&&o.active!==false).map(o=>({x:o.x,z:o.z,w:.8,d:.8}));
  for(const e of enemies){
    const s=e.stealth;if(!s)continue;
    if(!(e.health>0)){if(s.state!=='dead'){setState(e,'dead',now);e.aggro=false;}continue;}
    // hit or near-missed while not alert -> straight to alert (hitEnemy/alertEnemy set aggro)
    if(((e.hitSerial??0)!==s.hitSerial||(e.aggro&&!AWARE.has(s.state)))&&s.state!=='alert'){
      s.hitSerial=e.hitSerial??0;if(s.state==='asleep'||s.state==='groggy')e.infilAwake=true;
      setState(e,'alert',now,{sus:1,lastKnown:{x:player.x,z:player.z},lastSeenAt:now,radioAt:st.alarm?null:now+S.radioMs});
      st.events.push({type:'alert',id:e.id,at:now});
    }
    s.hitSerial=e.hitSerial??0;
    // hearing
    for(const n of noises){
      if(n.kind==='takedown'&&n.target===e.id)continue;
      if(!hears(e,n,soundWalls))continue;
      s.heardAt=now;
      if(s.state==='asleep'){wake(e,now,n);st.events.push({type:'woke',id:e.id,at:now});continue;}
      if(['patrol','suspicious','return','investigate','search'].includes(s.state)){
        s.sus=Math.min(.95,Math.max(s.sus,S.noiseSuspicion)+(s.state==='investigate'?.2:0));
        setState(e,'investigate',now,{lastKnown:{x:n.x,z:n.z},sus:s.sus});
        st.events.push({type:'heard',id:e.id,kind:n.kind,at:now});
      }
    }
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
        s.sus+=suspicionRate(d,range,{moving,running,bag})*dt*(s.state==='search'||s.state==='investigate'?1.3:1);
        if(s.sus>=1){
          setState(e,'alert',now,{sus:1,lastKnown:{x:player.x,z:player.z},lastSeenAt:now,radioAt:st.alarm?null:now+S.radioMs});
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
        if(now<s.until){break;}
        if(walkTo(e,goal,S.walkSpeed,dt,obstacles,floors,others_)){s.i=(s.i+1)%e.route.length;s.until=now+700;s.path=null;}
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
  stepAlarm(round,st,player,now);
  st.status=st.alarm?'alarm':anyAlert?'alert':anySearch?'search':'calm';
  return st.events;
}
