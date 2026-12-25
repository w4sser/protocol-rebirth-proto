// @hot stepCombat stepHazards
import {ENEMY_TUNING,isShieldTurret,rusherLungeSpeed} from './enemies.js?v=2.55.1';
import {audioEvent} from './audio.js?v=2.55.1';
import {ownRooms} from './perks.js?v=2.55.1';
import {RULES,hazardState} from './levels.js?v=2.55.1';
import {traceTargets,movePlayer,moveWithActors,aimEndpoint,shotContact} from './physics.mjs?v=2.55.1';
import {takeDamage,tickRound,hitEnemy,detonateDrum,igniteDrums,stepShelves} from './round.js?v=2.55.1-ftue-opening-v1';
import {houseWaypoint} from './house.js?v=2.55.1';
import {angleDiff,angleTo,turnToward,encounterDamage,inSightCone,sightRange} from './encounters.js?v=2.55.1';
import {detectionMultiplier} from './stakes.js?v=2.55.1';
import {dashInvulnerable} from './dash.js?v=2.55.1';
import {bridgeWaypoint} from './bridge-flow.mjs?v=2.55.1-bridge1';
import {activeInfil,infilGuidePath} from './infiltrate-level.js?v=2.55.1';
import '../data/raid-aggression.js?v=2.55.1';
const AG=globalThis.DATA.raidAggression,SINGLE_SHOT=Object.freeze([0]);

export function createCombat(level,now){
  ownRooms(level);
  const initial=level.rooms.findIndex(r=>Math.abs(level.start.x-r.x)<=r.w/2&&Math.abs(level.start.z-r.z)<=r.d/2);
  const grace=level.firstGraceMs??RULES.combat.graceMs;
  return {visited:new Set([initial]),graceUntil:now+grace,projectiles:[],blasts:[],nextId:0,moveAt:now+grace,nextFire:new Map(level.enemies.map((e,i)=>[e.id,now+grace+i*250]))};
}
// v2.22.4 hot-path scratch (reused every tick; traceTargets/moveWithActors only read them).
const hotPlayerBefore={x:0,z:0},NO_DELTA=Object.freeze({x:0,z:0}),hotPlayerTarget={x:0,z:0,r:.36,kind:'player'},targetList=[hotPlayerTarget];
const hotShotEnd={x:0,z:0},ENEMY_SHOT_AUDIO=Object.freeze({enemy:true}),coverList=[],coverBoxes=[];
function anyNearMissAggro(enemies){for(let i=0;i<enemies.length;i++){const e=enemies[i];if(e.aggro&&e.nearMissAt!=null)return true;}return false;}
// Pressing (data/raid-aggression.js): what an ordinary mobile enemy does once it has seen the player.
const presses=(round,e)=>!round.ftue&&!round.level.intro&&!e.introGuard&&!e.stealth&&!e.swarm&&e.speed>0&&e.type!=='generator';
// Someone who already saw the player does not wait out the arrival grace of the next room.
const hunting=(round,e)=>e.aggro&&e.health>0&&e.active!==false&&!e.sleeping&&presses(round,e);
function anyHunting(round){const list=round.level.enemies;for(let i=0;i<list.length;i++)if(hunting(round,list[i]))return true;return false;}
export const chaseSpeed=e=>Math.max(e.speed,Math.min(AG.chaseMax,Math.max(AG.chaseMin,e.speed*AG.chaseMul)));
// The player's velocity over the last ticks (smoothed), for leading a shot. `at` is any object that outlives the tick.
function trackVelocity(at,player,dt){
  const v=at.motion;
  if(!v){at.motion={x:player.x,z:player.z,vx:0,vz:0};return at.motion;} // hot-ok: once per raid and player
  if(dt>0){const k=Math.min(1,dt*8),mx=(player.x-v.x)/dt,mz=(player.z-v.z)/dt,jump=Math.hypot(mx,mz)>12; // a dash or a teleport is not a run
    if(!jump){v.vx+=(mx-v.vx)*k;v.vz+=(mz-v.vz)*k;}}
  v.x=player.x;v.z=player.z;return v;
}
// Spotted: wake the others in sight of the caller. They are startled first ("!") and never call on themselves.
function callOthers(round,caller,now,obstacles){
  caller.called=true;
  for(const e of round.level.enemies){
    if(e===caller||e.aggro||e.alertAt!=null||e.health<=0||e.active===false||e.sleeping||now<(e.stunnedUntil??0)||!presses(round,e))continue;
    if(Math.hypot(e.x-caller.x,e.z-caller.z)>AG.callRadius||traceTargets(caller,e,obstacles,[])?.kind==='wall')continue;
    e.alertAt=now+AG.callMs;e.called=true;
  }
}
// Where to walk to reach the player: straight at them when the way is clear, else through the doorways (authored
// floors have a doorway graph, seeded ones use the room's doors). Looked up a few times a second, and kept for a
// while when a corner stopped it (wedgedUntil).
function chaseWaypoint(round,enemy,player,now,obstacles,target){
  if(enemy.routeAt==null||now<enemy.routeAt||now-enemy.routeAt>=AG.routeMs){
    enemy.routeAt=now;enemy.routePoint=null;
    if(now<(enemy.wedgedUntil??0)||traceTargets(enemy,player,obstacles,[target])?.kind!=='player'){ // hot-ok: at most four times a second per chasing enemy
      if(round.level.infil&&activeInfil()){
        const path=infilGuidePath(enemy,player);
        let i=1;while(i<path.length-1&&Math.hypot(path[i].x-enemy.x,path[i].z-enemy.z)<.7)i++;
        if(i<path.length-1)enemy.routePoint=path[i];
      }else enemy.routePoint=doorwayWaypoint(round.level,enemy,player);
    }
  }
  return enemy.routePoint;
}
// Line-of-sight cover for one shooter: all solids plus a .75 box per other live enemy (pooled boxes).
function enemyCover(obstacles,enemies,self){coverList.length=0;for(let i=0;i<obstacles.length;i++)coverList.push(obstacles[i]);let n=0;
  for(let i=0;i<enemies.length;i++){const e=enemies[i];if(e===self||!(e.health>0)||e.active===false)continue;let b=coverBoxes[n];if(!b)b=coverBoxes[n]={x:0,z:0,w:.75,d:.75};n++;b.x=e.x;b.z=e.z;coverList.push(b);}
  return coverList;}
// One enemy's AI for one tick against one target player. Shared by the single-player loop and co-op
// (stepCombatCoop), where `round` is the targeted player's view and `player`/`dash` are theirs.
function stepEnemyAI(round,combat,enemy,player,now,dt,obstacles,dash,rule,target,motion){
    if(enemy.sleeping||now<combat.graceUntil&&enemy.nearMissAt==null&&!hunting(round,enemy))return;
    if(enemy.health<=0){enemy.windupAt=null;enemy.attackPhase=null;return;}
    if(enemy.active===false||enemy.type==='generator'||(enemy.nearMissAt==null&&now<(enemy.spawnedAt??-Infinity)+(enemy.graceMs??rule.graceMs)))return;
    if(enemy.attackWakeAt!=null){combat.nextFire.set(enemy.id,Math.min(combat.nextFire.get(enemy.id)??now,now));enemy.attackWakeAt=null;}
    // EMP: a stunned enemy neither moves nor fires; its wind-up and salvo are cancelled (a fresh telegraph follows).
    if(now<(enemy.stunnedUntil??0)){enemy.windupAt=null;enemy.attackPhase=null;enemy.attackTarget=null;enemy.alertAt=null;return;}
    // Decoy/BIT distract (M42): a lured enemy heads for the lure instead of the player and holds fire
    // until it ends -- even a stationary turret/sentry (speed 0) can't walk to it, but it still turns
    // to face it and holds fire, which is the whole point of distracting one.
    if(enemy.lureTarget&&now<(enemy.lureUntil??Infinity)){
      enemy.windupAt=null;enemy.attackPhase=null;enemy.alertAt=null;
      if(enemy.speed>0){
        const lx=enemy.lureTarget.x-enemy.x,lz=enemy.lureTarget.z-enemy.z,ld=Math.hypot(lx,lz);
        if(enemy.health>0&&ld>RULES.tools.lureStopDistance&&now>=combat.moveAt){
          stepEnemy(round,enemy,{x:enemy.lureTarget.x,z:enemy.lureTarget.z}, // hot-ok: only while lured
ld,obstacles,player,dt);
        }
      }
      if(enemy.facing!==undefined)enemy.facing=turnToward(enemy.facing,angleTo(enemy,enemy.lureTarget),6*dt);
      return;
    }
    // Called by another enemy (callOthers): startled for a moment, then it joins in. Patrols do this in patrolSight.
    if(enemy.alertAt!=null&&!enemy.patrol&&now>=enemy.alertAt){enemy.alertAt=null;enemy.aggro=true;}
    // Patrol: unaware until the sight cone catches the player (a 1 s "!" first) or it is shot.
    if(enemy.patrol&&!enemy.introGuard&&!enemy.aggro&&enemy.health>0)patrolSight(round,enemy,player,now,obstacles,target);
    // Detection: stealth shrinks the range at which an enemy notices you, a full bag grows it (bag weight, data/raid-stakes.js). Once noticed (or shot) it stays aggro.
    // PRB-14: infiltrate guards (enemy.stealth) are woken only by nodspel/stealth.js, never by proximity or a hit here.
    const seen=!enemy.patrol&&!enemy.stealth&&Math.hypot(player.x-enemy.x,player.z-enemy.z)<=(enemy.ftueNoticeRadius??rule.detectRange)*(1-(round.stats?.stealth??0))*detectionMultiplier(round)*(round.level?.aggroMul??1);
    if(seen||!enemy.stealth&&(enemy.lastHitAt!=null||enemy.nearMissAt!=null))enemy.aggro=true;
    if(!enemy.aggro){enemy.windupAt=null;return;}
    enemy.alertAt=null;
    const press=presses(round,enemy);
    if(press&&!enemy.called)callOthers(round,enemy,now,obstacles);
    if(enemy.introGuard||enemy.encounter==='guard'||enemy.encounter==='turret'||isShieldTurret(enemy)){stepGuard(round,enemy,combat,player,now,dt,obstacles,target);return;}
    if(enemy.type==='rusher'&&!enemy.swarm){stepCharger(round,enemy,combat,player,now,dt,obstacles,dash);return;}
    if(enemy.windupAt==null)enemy.facing=turnToward(enemy.facing??angleTo(enemy,player),angleTo(enemy,player),RULES.shooting.telegraphs.turnRadPerSec*dt);
    if(enemy.windupAt==null && enemy.health>0 && enemy.speed && (press||now>=combat.moveAt||enemy.nearMissAt!=null)){
      const distance=Math.hypot(player.x-enemy.x,player.z-enemy.z);
      // through the house doorway when the player is on the other side of the shell
      const way=houseWaypoint(round.level.house,enemy,player)??(press?chaseWaypoint(round,enemy,player,now,obstacles,target):enemy.swarm?doorwayWaypoint(round.level,enemy,player):null),goal=way??player,gd=Math.hypot(goal.x-enemy.x,goal.z-enemy.z);
      const standoff=(enemy.standoff??rule.standoff)*(press?AG.standoffMul:1);
      if(gd>1e-6&&(way||distance>standoff) && (distance<(press?AG.leash:14)||enemy.swarm)){
        const fx=enemy.x,fz=enemy.z,speed=press?chaseSpeed(enemy):enemy.speed;
        stepEnemy(round,enemy,goal,gd,obstacles,player,dt,speed);
        if(press&&!way&&Math.hypot(enemy.x-fx,enemy.z-fz)<speed*dt*.3){enemy.wedgedUntil=now+AG.wedgedMs;enemy.routeAt=null;}
      }else if(press&&distance>1e-6&&distance<AG.backOffM){
        // Face to face it gives ground, so an enemy in a doorway can always be pushed back out of it.
        stepEnemy(round,enemy,{x:enemy.x*2-player.x,z:enemy.z*2-player.z},distance,obstacles,player,dt,chaseSpeed(enemy)); // hot-ok: small goal object
      }else if(press&&gd>1e-6){
        // In position: circle the player instead of standing still. The side flips on a clock, and at once at a wall.
        if(enemy.strafeUntil==null||now>=enemy.strafeUntil){enemy.strafeSide=-(enemy.strafeSide??(enemy.id.charCodeAt(enemy.id.length-1)%2?1:-1));enemy.strafeUntil=now+AG.strafeMs;}
        const sx=enemy.x,sz=enemy.z,speed=chaseSpeed(enemy)*AG.strafeMul,side=enemy.strafeSide;
        // hot-ok: small goal object, same as every other walking step
        stepEnemy(round,enemy,{x:enemy.x-(player.z-enemy.z)*side/gd,z:enemy.z+(player.x-enemy.x)*side/gd},1,obstacles,player,dt,speed);
        if(Math.hypot(enemy.x-sx,enemy.z-sz)<speed*dt*.3){
          // No room to circle (a doorway, a corner): turn round, and press in so it never plugs the passage.
          enemy.strafeUntil=now;if(enemy.type!=='thrower'&&distance>AG.pressInM)stepEnemy(round,enemy,goal,gd,obstacles,player,dt,speed);
        }
      }
    }
    if(enemy.health<=0 || now<combat.nextFire.get(enemy.id))return;
    const distance=Math.hypot(player.x-enemy.x,player.z-enemy.z);
    if(enemy.windupAt==null){
      if(distance<.1 || distance>rule.range*(enemy.rangeMul??1))return;
      const cover=enemyCover(obstacles,round.level.enemies,enemy);
      if(traceTargets(enemy,player,cover,targetList)?.kind!=='player')return;
      // hot-ok: attack target is kept on the enemy for the whole windup (only on windup start)
      enemy.attackTarget={x:player.x,z:player.z};enemy.windupAt=now+telegraphDuration(enemy,round.level);
      enemy.aimLockAt=enemy.windupAt-(enemy.type==='sentry'?RULES.shooting.telegraphs.sentryLockMs:0);
      enemy.aimTracks=press&&enemy.type!=='thrower';if(enemy.aimTracks)enemy.aimLockAt=enemy.windupAt-AG.lockMs;
    }
    if(enemy.aimTracks&&now<enemy.aimLockAt){
      // Tracking: the drawn line follows the player with the lead it will have, so what you see is where it goes.
      const lead=motion?Math.min(AG.leadMaxM,Math.hypot(motion.vx,motion.vz)*distance/rule.bulletSpeed*AG.leadMul):0,l=motion?Math.hypot(motion.vx,motion.vz)||1:1;
      enemy.attackTarget.x=player.x+(motion?motion.vx/l*lead:0);enemy.attackTarget.z=player.z+(motion?motion.vz/l*lead:0);
      enemy.facing=angleTo(enemy,enemy.attackTarget);
      // It walks in while it aims, and plants its feet when the line locks.
      if(distance>(enemy.standoff??rule.standoff)*AG.standoffMul)stepEnemy(round,enemy,player,distance,obstacles,player,dt,chaseSpeed(enemy)*AG.aimWalkMul);
    }
    if(enemy.type==='sentry'&&now<enemy.aimLockAt)enemy.attackTarget={x:player.x,z:player.z}; // hot-ok: sentry aim tracking only; reusing the object risks aliasing the locked aim
    if(now<enemy.windupAt)return;
    enemy.windupAt=null;
    if(enemy.type==='thrower'){lobGrenade(round,combat,enemy,now);return;}
    const aim=enemy.attackTarget,lockedDistance=Math.hypot(aim.x-enemy.x,aim.z-enemy.z)||1;
    const dx=(aim.x-enemy.x)/lockedDistance,dz=(aim.z-enemy.z)/lockedDistance;
    const info=shotInfo(round,enemy),life=rule.range*(enemy.rangeMul??1)/rule.bulletSpeed,burst=press&&enemy.type==='grunt'?AG.burstDegrees:SINGLE_SHOT;
    if(burst!==SINGLE_SHOT)info.damage=Math.max(1,Math.round((info.damage??round.level.enemyDamage??rule.damage)*AG.burstDamageMul));
    for(let i=0;i<burst.length;i++){
      const a=burst[i]*Math.PI/180,c=Math.cos(a),n=Math.sin(a);
      // hot-ok: new projectiles on fire only
      combat.projectiles.push({id:++combat.nextId,x:enemy.x,z:enemy.z,dx:dx*c-dz*n,dz:dx*n+dz*c,life,...info,...(i?{releaseAt:now+i*AG.burstGapMs}:null)});
    }
    enemy.lastShotAt=now; // render-only: drives the patrol_grunt short_machine_gun recoil (nodspel/enemy-animation.js)
    const cooldown=(enemy.cooldownMs??round.level.enemyCooldownMs??rule.cooldownMs)*(enemy.cooldownMul??1)*(press?AG.cooldownMul:1);
    combat.nextFire.set(enemy.id,now+Math.max(cooldown,enemy.type==='sentry'?RULES.shooting.telegraphs.sentryRecoveryMs:0));
}
// Co-op (docs/multiplayer-plan.md): round.coop is [{position,view,dash}] where view is that player's
// round (own health, bag, stats). Each enemy fights the nearest living player and keeps that target
// until another player is clearly closer; enemy shots can hit any living player.
const coopTargets=[];
function coopTargetFor(enemy,players){
  let best=null,bd=Infinity,current=null,cd=Infinity;
  for(let i=0;i<players.length;i++){const p=players[i],d=Math.hypot(p.position.x-enemy.x,p.position.z-enemy.z);if(d<bd){bd=d;best=p;}if(p.id===enemy.targetPlayer){current=p;cd=d;}}
  const pick=current&&cd<=bd*RULES.coop.retargetRatio?current:best;enemy.targetPlayer=pick.id;return pick;
}
function stepCombatCoop(round,combat,now,dt,obstacles){
  const players=round.coop.filter(p=>!p.view.over); // hot-ok: co-op server tick, at most 4 players
  if(!players.length)return;
  const rooms=round.level.rooms;
  for(const p of players){
    const player=p.position;let room=-1;
    for(let i=0;i<rooms.length;i++){const r=rooms[i];if(Math.abs(player.x-r.x)<=r.w/2&&Math.abs(player.z-r.z)<=r.d/2){room=i;break;}}
    if(room>=0&&!combat.visited.has(room)){
      enterRoom(round,combat,room,now);
    }
    Object.assign(player,moveWithActors(player,NO_DELTA,round.level.enemies,obstacles,round.level.floors,RULES.playerRadius));
  }
  const lead=players[0];
  stepPatrolWalk(round,lead.position,now,dt,obstacles);
  for(const p of players)stepSpawners(round,combat,p.position,now);
  stepBlasts(round,combat,lead.position,now,lead.dash,obstacles);
  stepDrums(round,now,obstacles,lead.position);
  for(const p of players)stepShelves(p.view,p.position,now);
  if(now<combat.graceUntil&&!anyNearMissAggro(round.level.enemies)&&!anyHunting(round))return;
  const rule=RULES.combat,target=hotPlayerTarget;
  for(const p of players)trackVelocity(p,p.position,dt);
  for(const enemy of round.level.enemies){
    const p=coopTargetFor(enemy,players);target.x=p.position.x;target.z=p.position.z;
    stepEnemyAI(p.view,combat,enemy,p.position,now,dt,obstacles,p.dash,rule,target,p.motion);
  }
  coopTargets.length=0;
  for(const p of players)if(!p.view.over)coopTargets.push({x:p.position.x,z:p.position.z,r:.36,kind:'player',player:p}); // hot-ok: co-op server tick
  for(let i=combat.projectiles.length-1;i>=0;i--){
    const b=combat.projectiles[i];if(b.sleeping)continue;if(now<(b.releaseAt??0))continue;
    if(!b.audioStarted){b.audioStarted=true;audioEvent('shoot',ENEMY_SHOT_AUDIO);}
    const end=hotShotEnd;end.x=b.x+b.dx*rule.bulletSpeed*dt;end.z=b.z+b.dz*rule.bulletSpeed*dt;
    const hit=traceTargets(b,end,obstacles,coopTargets);b.life-=dt;
    if(hit?.kind==='wall')audioEvent('impact');
    if(hit||b.life<=0){
      if(hit?.kind==='player'){const p=hit.target.player;p.view.lastHit={source:b.source??'Enemy',enemyId:b.enemyId,attack:b.attack??'projectile',at:now};if(!dashInvulnerable(p.dash,now))takeDamage(p.view,b.damage??round.level.enemyDamage??rule.damage,now);}
      combat.projectiles.splice(i,1);
    }else{b.x=end.x;b.z=end.z;}
  }
}
// First visit to a room: everyone who has not seen the player waits out the arrival grace. A hunter keeps coming,
// and its shots stay in the air.
function enterRoom(round,combat,room,now){
  combat.visited.add(room);combat.graceUntil=now+RULES.combat.graceMs;combat.moveAt=combat.graceUntil;
  if(!anyHunting(round))combat.projectiles.length=0;
  for(const enemy of round.level.enemies)if(!hunting(round,enemy))combat.nextFire.set(enemy.id,Math.max(combat.nextFire.get(enemy.id)??0,combat.graceUntil));
}
export function stepCombat(round,combat,player,now,dt,obstacles,dash=null){
  tickRound(round,now);if(round.pauseAt!=null||round.over)return;
  if(round.coop)return stepCombatCoop(round,combat,now,dt,obstacles);
  let room=-1;{const rooms=round.level.rooms;for(let i=0;i<rooms.length;i++){const r=rooms[i];if(Math.abs(player.x-r.x)<=r.w/2&&Math.abs(player.z-r.z)<=r.d/2){room=i;break;}}}
  if(room>=0&&!combat.visited.has(room)){
    enterRoom(round,combat,room,now);
  }
  const playerBefore=hotPlayerBefore;playerBefore.x=player.x;playerBefore.z=player.z;
  Object.assign(player,moveWithActors(player,NO_DELTA,round.level.enemies,obstacles,round.level.floors,RULES.playerRadius));
  round.playerMoving=!!round.playerMoving||Math.hypot(player.x-playerBefore.x,player.z-playerBefore.z)>RULES.shooting.movementEpsilon;
  const motion=trackVelocity(combat,player,dt);
  // Encounters that run on their own clock: patrols keep walking and spawn points keep counting through the arrival grace.
  stepPatrolWalk(round,player,now,dt,obstacles);
  stepSpawners(round,combat,player,now);
  stepBlasts(round,combat,player,now,dash,obstacles);
  stepDrums(round,now,obstacles,player);
  stepShelves(round,player,now);
  if(now<combat.graceUntil&&!anyNearMissAggro(round.level.enemies)&&!anyHunting(round))return;
  const rule=RULES.combat,target=hotPlayerTarget;target.x=player.x;target.z=player.z;
  for(const enemy of round.level.enemies)stepEnemyAI(round,combat,enemy,player,now,dt,obstacles,dash,rule,target,motion);
  for(let i=combat.projectiles.length-1;i>=0;i--){
    const b=combat.projectiles[i];if(b.sleeping)continue;if(now<(b.releaseAt??0))continue;
    if(!b.audioStarted){b.audioStarted=true;audioEvent('shoot',ENEMY_SHOT_AUDIO);}
    const end=hotShotEnd;end.x=b.x+b.dx*rule.bulletSpeed*dt;end.z=b.z+b.dz*rule.bulletSpeed*dt;
    const hit=traceTargets(b,end,obstacles,targetList);b.life-=dt;
    if(hit?.kind==='wall')audioEvent('impact');
    if(hit&&round.feedback){const at=shotContact(b,end,hit,obstacles);round.feedback.impact(at.x,at.z,false);}
    // hot-ok: lastHit record only when a shot connects
    if(hit||b.life<=0){if(hit?.kind==='player'){round.lastHit={source:b.source??'Enemy',enemyId:b.enemyId,attack:b.attack??'projectile',at:now};if(!dashInvulnerable(dash,now))takeDamage(round,b.damage??round.level.enemyDamage??rule.damage,now);}combat.projectiles.splice(i,1);}
    else{b.x=end.x;b.z=end.z;}
  }
}

// Ordinary shots share the minimum warning. Phase 1 chargers have an explicit 600 ms wind-up after stalking.
export function telegraphDuration(enemy,level={}){
  const T=RULES.shooting.telegraphs;
  if(enemy.type==='rusher'&&!enemy.swarm)return ENEMY_TUNING.rusher.windupMs;
  const requested=enemy.type==='sentry'?T.sentryMs:T.gruntMs;
  return Math.max(RULES.encounters.telegraphMs,requested,enemy.windupMs??level.enemyWindupMs??0);
}
function stepCharger(round,e,combat,player,now,dt,obstacles,dash){
  const T=RULES.shooting.telegraphs,R=ENEMY_TUNING.rusher;
  if(e.attackPhase==='charge'){
    const step=Math.min(e.chargeRemaining,rusherLungeSpeed(e)*dt),dir=e.chargeDirection;
    const endpoint=aimEndpoint(e,dir,step,obstacles.map(o=>({...o,w:o.w+T.enemyRadius*2,d:o.d+T.enemyRadius*2})));
    const travelled=Math.hypot(endpoint.x-e.x,endpoint.z-e.z);
    const hit=traceTargets(e,endpoint,[],[{...player,r:RULES.playerRadius+T.enemyRadius,kind:'player'}]);
    if(hit&&!e.chargeHit){e.chargeHit=true;round.lastHit={source:'rusher',enemyId:e.id,attack:'charge',at:now};if(!dashInvulnerable(dash,now))takeDamage(round,round.level.enemyDamage??RULES.combat.damage,now);}
    e.x=endpoint.x;e.z=endpoint.z;e.chargeRemaining-=travelled;
    if(travelled<step-T.collisionEpsilon){e.stunnedUntil=now+R.stunMs;e.wallStunUntil=e.stunnedUntil;e.stalkUntil=null;e.attackPhase=null;e.windupAt=null;combat.nextFire.set(e.id,e.stunnedUntil);}
    else if(e.chargeRemaining<=T.collisionEpsilon){e.attackPhase='recovery';e.stalkUntil=null;combat.nextFire.set(e.id,now+R.recoveryMs);}
    return;
  }
  if(now<(combat.nextFire.get(e.id)??0))return;
  if(e.attackPhase==='recovery')e.attackPhase=null;
  if(e.windupAt==null){
    const distance=Math.hypot(player.x-e.x,player.z-e.z);
    e.stalkUntil??=now+R.stalkMs;
    // Reach the 4-6 m ring, then orbit before committing to a straight charge.
    if(distance>R.stalkMax||distance<R.stalkMin||now<e.stalkUntil){
      e.attackPhase='stalk';
      if((now>=combat.moveAt||hunting(round,e))&&e.speed>0&&distance>1e-6){
        const radial=distance>R.stalkMax?1:distance<R.stalkMin?-1:0;
        const dx=(player.x-e.x)/distance,dz=(player.z-e.z)/distance;
        const goal={x:e.x+dx*radial-dz,z:e.z+dz*radial+dx};
        const way=houseWaypoint(round.level.house,e,goal)??goal;
        stepEnemy(round,e,way,Math.hypot(way.x-e.x,way.z-e.z),obstacles,player,dt);
      }
      e.facing=angleTo(e,player);return;
    }
    e.facing=angleTo(e,player);e.chargeDirection={x:Math.sin(e.facing),z:Math.cos(e.facing)};
    e.attackTarget={x:e.x+e.chargeDirection.x*T.chargerRange,z:e.z+e.chargeDirection.z*T.chargerRange};
    e.windupAt=now+telegraphDuration(e,round.level);e.attackPhase='warning';return;
  }
  if(now>=e.windupAt){e.windupAt=null;e.attackPhase='charge';e.chargeRemaining=T.chargerRange;e.chargeHit=false;}
}

// Grenade thrower: after its warning it lobs a blast onto the ringed spot; it detonates fuseMs later (stepBlasts).
// A thrower killed during the warning never lobs; a blast already in the air still lands (leave the ring).
function lobGrenade(round,combat,enemy,now){
  const G=RULES.encounters.grenadier,at=enemy.attackTarget;enemy.attackTarget=null;
  if(at)commitShell(combat,enemy,at,now,G.radius,G.fuseMs,enemy.encounter??enemy.type??'thrower');
  combat.nextFire.set(enemy.id,now+G.cooldownMs*(presses(round,enemy)?AG.cooldownMul:1));
}
const SPARES_SOURCE=Object.freeze({sparesSource:true});
// A committed shell (grenadier lob, overloaded boss): lands on `at` after fuseMs, ring shown until then.
function commitShell(combat,enemy,at,now,radius,fuseMs,source,extra=null){
  combat.blasts.push({id:++combat.nextId,x:at.x,z:at.z,fromX:enemy.x,fromZ:enemy.z,radius,at:now,detonateAt:now+fuseMs,source,enemyId:enemy.id,...extra});audioEvent('mortar-launch');
}
// Modest radial impulse using existing swept collision and floor restrictions.
// At the exact blast centre the incoming shell direction is a stable fallback.
function pushFromBlast(target,blast,strength,blockers,floors,radius){
  const dx=target.x-blast.x,dz=target.z-blast.z,dist=Math.hypot(dx,dz);
  const fromX=blast.x-(blast.fromX??blast.x-1),fromZ=blast.z-(blast.fromZ??blast.z);
  const fallback=Math.hypot(fromX,fromZ)||1;
  const nx=dist>1e-6?dx/dist:fromX/fallback,nz=dist>1e-6?dz/dist:fromZ/fallback;
  const travel=strength*(1-.5*Math.min(1,dist/blast.radius));
  const next=movePlayer(target,{x:nx*travel,z:nz*travel},blockers,floors,radius);
  target.x=next.x;target.z=next.z;
}
function stepBlasts(round,combat,player,now,dash=null,obstacles=[]){
  for(let i=combat.blasts.length-1;i>=0;i--){
    const b=combat.blasts[i];if(b.sleeping)continue;if(now<b.detonateAt)continue;
    combat.blasts.splice(i,1); // a committed shell detonates once, even if its thrower died
    round.feedback?.explosion(b.x,b.z,b.radius);audioEvent('explosion');
    const G=RULES.encounters.grenadier,actors=round.level.enemies;
    // Snapshot eligibility before pushing anyone: the original ring defines all hits.
    const targets=actors.filter(e=>e.health>0&&e.active!==false&&!e.sleeping&&e.type!=='generator'&&!(b.sparesSource&&e.id===b.enemyId)&&Math.hypot(e.x-b.x,e.z-b.z)<=b.radius);
    const playerHit=Math.hypot(player.x-b.x,player.z-b.z)<=b.radius;
    for(const enemy of targets){
      const blockers=[...obstacles,{x:player.x,z:player.z,r:RULES.playerRadius},
        ...actors.filter(e=>e!==enemy&&e.health>0&&e.active!==false).map(e=>({x:e.x,z:e.z,r:e.r??.48}))];
      pushFromBlast(enemy,b,G.knockback,blockers,round.level.floors,enemy.r??.48);
      // Use actual damage/death feedback, without the Operator's on-kill heal.
      // Null origin permits AoE to bypass directional front shields.
      hitEnemy(round,enemy.id,now,G.enemyDamage,null,{grantKillHeal:false});
    }
    if(round.coop){
      for(const p of round.coop){
        if(p.view.over||Math.hypot(p.position.x-b.x,p.position.z-b.z)>b.radius||dashInvulnerable(p.dash,now))continue;
        const blockers=[...obstacles,...actors.filter(e=>e.health>0&&e.active!==false).map(e=>({x:e.x,z:e.z,r:e.r??.48}))];
        pushFromBlast(p.position,b,G.knockback,blockers,round.level.floors,RULES.playerRadius);
        p.view.lastHit={source:b.source,enemyId:b.enemyId,attack:'grenade',at:now};
        takeDamage(p.view,encounterDamage(p.view,'grenadier'),now);
      }
    }else if(playerHit&&!dashInvulnerable(dash,now)){
      const blockers=[...obstacles,...actors.filter(e=>e.health>0&&e.active!==false).map(e=>({x:e.x,z:e.z,r:e.r??.48}))];
      pushFromBlast(player,b,G.knockback,blockers,round.level.floors,RULES.playerRadius);
      round.lastHit={source:b.source,enemyId:b.enemyId,attack:'grenade',at:now};
      takeDamage(round,encounterDamage(round,'grenadier'),now);
    }
    igniteDrums(round,b.x,b.z,b.radius,now); // a grenadier blast cooks off any fuel drum caught in its ring
    (combat.booms??=[]).push({x:b.x,z:b.z,radius:b.radius,at:now});
  }
  if(combat.booms)combat.booms=combat.booms.filter(b=>now-b.at<600);
}
// A cooking (chain-ignited) drum detonates once its short telegraph (RULES.drum.chainDelayMs) elapses --
// this is the only place a drum goes off without a direct shot. `player` defaults to round.shooter.
function stepDrums(round,now,obstacles,player){
  for(const drum of round.level.barrels??[]){
    if(drum.active||drum.cookingAt==null)continue;
    if(now>=drum.cookingAt+(drum.chainDelayMs??RULES.drum.chainDelayMs))detonateDrum(round,drum.id,now,obstacles,player);
  }
}

// Encounter shots carry their source (for the result-screen tip) and a damage capped at maxHitFraction of max HP.
function shotInfo(round,enemy){return {source:enemy.introGuard?'Cache guard':enemy.encounter??enemy.type??'grunt',enemyId:enemy.id,attack:(enemy.encounter==='turret'||isShieldTurret(enemy))?'fan':'projectile',...(enemy.encounter&&RULES.encounters[enemy.encounter]?.damagePct?{damage:encounterDamage(round,enemy.encounter)}:{})};}

// Swarm rushers chase in a straight line, which wedges them on a doorway's corner. When the player is in another
// room or in a corridor they first head for the doorway that is closest to the player, then through it; in a
// corridor (straight) or in the same room they simply go for the player, so a corridor makes them queue up.
function doorwayWaypoint(level,enemy,player){
  const inRoom=p=>level.rooms.findIndex(r=>Math.abs(p.x-r.x)<=r.w/2&&Math.abs(p.z-r.z)<=r.d/2);
  const here=inRoom(enemy);if(here<0||here===inRoom(player))return null;
  const room=level.rooms[here];let best=null,bd=Infinity;
  for(const d of room.doors){const mouth={x:room.x+d.x*room.w/2,z:room.z+d.z*room.d/2},k=Math.hypot(player.x-mouth.x,player.z-mouth.z);if(k<bd){bd=k;best=mouth;best.out={x:mouth.x+d.x*.9,z:mouth.z+d.z*.9};}}
  if(!best)return null;
  return Math.hypot(enemy.x-best.x,enemy.z-best.z)<1.1?best.out:best;
}

// One movement step towards `goal` (gd = distance), blocked by walls, the player and other enemies.
function stepEnemy(round,enemy,goal,gd,obstacles,player,dt,speed=enemy.speed){
  const blockers=[...obstacles,{...player,r:RULES.playerRadius},...round.level.enemies.filter(e=>e!==enemy&&e.health>0&&e.active!==false).map(e=>({x:e.x,z:e.z,r:e.r??.48}))];
  // All moving enemies use the same bridge waypoints as players, not only
  // swarm rushers. Route through the centered approach before chasing a
  // target on another island. This prevents corner-cutting into side rocks.
  const routed=bridgeWaypoint(round.level,enemy,goal)??goal;
  const routeDistance=Math.hypot(routed.x-enemy.x,routed.z-enemy.z);
  if(routeDistance<1e-6)return;
  const step=Math.min(routeDistance,speed*dt);
  const dx=(routed.x-enemy.x)/routeDistance*step,dz=(routed.z-enemy.z)/routeDistance*step;
  let next=movePlayer(enemy,{x:dx,z:dz},blockers,round.level.floors,.48);
  // Swarm rushers that get wedged on a pedestal / corner step round it (keeping the side they chose) instead of grinding in place.
  // The sidestep is committed for a moment, otherwise the next normal step just slides them back onto the corner.
  let nearBridge=false;
  if(round.level.archipelago)for(const f of round.level.floors)if(f.dir&&
    Math.abs(enemy.x-f.x)<=f.w/2+1.1&&Math.abs(enemy.z-f.z)<=f.d/2+1.1){nearBridge=true;break;}
  // Every bot can negotiate a passing lane on a bridge, not only swarmers.
  // Otherwise opposite-direction bots both aim for the center and deadlock.
  if(enemy.swarm||nearBridge){
    const sidestep=side=>movePlayer(enemy,{x:-dz*side+dx*.3,z:dx*side+dz*.3},blockers,round.level.floors,.48);
    if((enemy.slideLeft??0)>0){enemy.slideLeft-=dt;next=sidestep(enemy.slide);}
    else if(Math.hypot(next.x-enemy.x,next.z-enemy.z)<step*.3){
      enemy.slide??=1;
      for(const side of [enemy.slide,-enemy.slide]){const alt=sidestep(side);
        if(Math.hypot(alt.x-enemy.x,alt.z-enemy.z)>=step*.3){next=alt;enemy.slide=side;enemy.slideLeft=.4;break;}}
    }
  }
  enemy.x=next.x;enemy.z=next.z;
}
// Stationary shooter: intro guard (RULES.intro), Core guard and turret (RULES.encounters.*). A visible warning line,
// then a committed salvo, then a recovery window. Encounter guards also turn slowly towards the player and only
// start a warning when the player is inside their fire arc, so walking round behind them is safe.
export function guardShotDirections(enemy){
  if((enemy.encounter==='turret'||isShieldTurret(enemy))&&!enemy.introGuard)return enemy.attackDirections??[];
  if(!enemy.attackTarget)return [];
  const dx=enemy.attackTarget.x-enemy.x,dz=enemy.attackTarget.z-enemy.z,d=Math.hypot(dx,dz)||1;
  return [{x:dx/d,z:dz/d}];
}
function stepGuard(round,enemy,combat,player,now,dt,obstacles,target){
  if(enemy.health<=0){enemy.attackPhase=null;enemy.windupAt=null;return;}
  const intro=!!enemy.introGuard,base=intro?RULES.intro:RULES.encounters[enemy.encounter];
  // Boss phase 2 (DEAD AIR turret, data/raid-dead-air.js overload): once at or below its threshold it stays overloaded.
  const O=enemy.overload;
  if(O&&!enemy.overloaded&&enemy.maxHealth&&enemy.health<=enemy.maxHealth*O.atFraction){enemy.overloaded=true;enemy.overloadedAt=now;}
  // hot-ok: built once, on the frame the boss overloads
  const cfg=enemy.overloaded?(enemy.overloadCfg??={...base,burstShots:O.burstShots??base.burstShots,recoveryMs:O.recoveryMs??base.recoveryMs,turnRadPerSec:O.turnRadPerSec??base.turnRadPerSec}):base;
  if(!intro)enemy.facing=turnToward(enemy.facing??angleTo(enemy,player),angleTo(enemy,player),cfg.turnRadPerSec*dt);
  if(enemy.attackPhase==='recovery'&&now<enemy.recoverUntil)return;
  if(enemy.attackPhase==='recovery'){enemy.attackPhase=null;enemy.attackTarget=null;}
  if(!enemy.attackPhase){
    if(now<(combat.nextFire.get(enemy.id)??0)||Math.hypot(player.x-enemy.x,player.z-enemy.z)>RULES.combat.range*(enemy.rangeMul??1))return;
    if(!intro&&angleDiff(enemy.facing,angleTo(enemy,player))>cfg.fireHalfAngleDeg*Math.PI/180)return;
    if(traceTargets(enemy,player,obstacles,[target])?.kind!=='player')return;
    enemy.attackTarget={x:player.x,z:player.z};enemy.attackPhase='warning';enemy.windupAt=now+Math.max(RULES.encounters.telegraphMs,cfg.warningMs);
    if((enemy.encounter==='turret'||isShieldTurret(enemy))&&!intro){
      const heading=Math.atan2(player.z-enemy.z,player.x-enemy.x);
      enemy.attackDirections=RULES.shooting.turretFanDegrees.map(degrees=>{
        const angle=heading+degrees*Math.PI/180;return {x:Math.cos(angle),z:Math.sin(angle)};
      });
    }
  }
  if(enemy.attackPhase==='warning'&&now>=enemy.windupAt){
    enemy.attackPhase='burst';enemy.burstStartedAt=now;enemy.burstEndsAt=now+(cfg.burstShots-1)*cfg.burstIntervalMs;enemy.windupAt=null;
    const directions=guardShotDirections(enemy);
    // The committed salvo is independent of the shooter. Cover traces its whole
    // path; rapid stationary fire cannot erase already committed bullets.
    const info=shotInfo(round,enemy);
    for(let i=0;i<cfg.burstShots;i++){
      const dir=directions[i%directions.length];
      combat.projectiles.push({id:++combat.nextId,x:enemy.x,z:enemy.z,dx:dir.x,dz:dir.z,releaseAt:now+i*cfg.burstIntervalMs,life:RULES.combat.range*(enemy.rangeMul??1)/RULES.combat.bulletSpeed,...info});
    }
  }
  if(enemy.attackPhase==='burst'&&now>=enemy.burstEndsAt){
    enemy.attackPhase='recovery';enemy.recoverUntil=now+cfg.recoveryMs;combat.nextFire.set(enemy.id,enemy.recoverUntil);
    // Overloaded: the salvo ends with a shell on the player's spot, landing inside the recovery window.
    if(enemy.overloaded&&O.lob){
      commitShell(combat,enemy,player,now,O.radius??RULES.encounters.grenadier.radius,O.fuseMs??RULES.encounters.grenadier.fuseMs,enemy.encounter??enemy.type,SPARES_SOURCE);
    }
  }
}

// ---- patrol: fixed loop, visible sight cone ----
function stepPatrolWalk(round,player,now,dt,obstacles){
  for(const e of round.level.enemies){
    const P=e.patrol;if(e.sleeping||!P||e.introGuard||e.active===false||e.health<=0||e.aggro||e.alertAt!=null)continue;
    e.sight=sightRange(round);
    if(now<(e.stunnedUntil??0)||(e.lureTarget&&e.speed>0&&now<(e.lureUntil??Infinity)))continue;
    const R=RULES.encounters.patrol,goal=P.points[P.i%P.points.length],gd=Math.hypot(goal.x-e.x,goal.z-e.z);
    if(now<(e.pauseUntil??0)){e.facing=turnToward(e.facing??0,angleTo(e,goal),P.turn*dt);continue;}
    if(gd<.12){P.i=(P.i+1)%P.points.length;e.pauseUntil=now+R.pauseMs;continue;}
    const heading=angleTo(e,goal);e.facing=turnToward(e.facing??heading,heading,P.turn*dt);
    if(angleDiff(e.facing,heading)>.35)continue;
    const blockers=[...obstacles,{...player,r:RULES.playerRadius},...round.level.enemies.filter(o=>o!==e&&o.health>0&&o.active!==false).map(o=>({x:o.x,z:o.z,r:o.r??.48}))];
    const step=Math.min(gd,P.speed*dt),next=movePlayer(e,{x:(goal.x-e.x)/gd*step,z:(goal.z-e.z)/gd*step},blockers,round.level.floors,.48);
    e.x=next.x;e.z=next.z;
  }
}
// Seen = player inside the cone (range shrinks with stealth) with a clear line, or right behind the patrol (bump radius).
// Being seen starts a 1 s "!" (alertAt); when it runs out the patrol goes aggro. A shot patrol is aggro at once (see stepCombat).
function patrolSight(round,enemy,player,now,obstacles,target){
  const R=RULES.encounters.patrol,range=enemy.sight=sightRange(round),stealth=round.stats?.stealth??0;
  if(enemy.alertAt!=null){if(now>=enemy.alertAt){enemy.aggro=true;enemy.alertAt=null;}return;}
  const d=Math.hypot(player.x-enemy.x,player.z-enemy.z);
  const inView=inSightCone(enemy,player,range,R.coneHalfAngleDeg)||d<=R.bumpRadius*(1-stealth);
  if(inView&&traceTargets(enemy,player,obstacles,[target])?.kind==='player'){enemy.alertAt=now+R.alertMs;}
}

// ---- swarm: a spawn point arms, warns for 1 s, then releases its rushers together ----
function stepSpawners(round,combat,player,now){
  for(const sp of round.level.spawners??[]){
    if(sp.sleeping)continue;
    if(sp.state==='armed'){if(Math.hypot(player.x-sp.x,player.z-sp.z)<=sp.trigger){sp.state='warning';sp.spawnAt=now+sp.warnMs;}continue;}
    if(sp.state!=='warning'||now<sp.spawnAt)continue;
    sp.state='spawned';
    for(const e of round.level.enemies)if(e.swarm===sp.id&&e.health>0){e.active=true;e.aggro=true;e.spawnedAt=now;combat.nextFire.set(e.id,now+sp.emergeMs);}
  }
}

// All live pads affect both sides. Enemy carry is scalar scratch, reset outside live pads.
export function stepHazards(round,player,now,dt,dash=null){
  tickRound(round,now);if(round.pauseAt!=null||round.over||!round.level.hazards?.length)return false;
  for(const enemy of round.level.enemies){
    if(enemy.health<=0||enemy.active===false||enemy.sleeping)continue;
    let live=false;
    for(const h of round.level.hazards){
      const state=hazardState(h,now);
      if(state!=='on'&&state!=='overload')continue;
      if(Math.abs(enemy.x-h.x)>h.w/2||Math.abs(enemy.z-h.z)>h.d/2)continue;
      live=true;enemy.shockCarry=(enemy.shockCarry??0)+RULES.junction.enemyDps*dt;
      enemy.stunnedUntil=Math.max(enemy.stunnedUntil??0,now+RULES.junction.stunMs);
      if(enemy.shockCarry>=1){const dmg=Math.floor(enemy.shockCarry);enemy.shockCarry-=dmg;hitEnemy(round,enemy.id,now,dmg,null);}
      break;
    }
    if(!live)enemy.shockCarry=0;
  }
  let damaged=false;
  for(const h of round.level.hazards){
    const state=hazardState(h,now);
    if((state!=='on'&&state!=='overload')||Math.abs(player.x-h.x)>h.w/2||Math.abs(player.z-h.z)>h.d/2||dashInvulnerable(dash,now)){h.carry=0;continue;}
    h.carry=(h.carry??0)+(h.dps??RULES.hazard.damagePerSecond)*dt;
    // hot-ok: lastHit record only on a damage tick
    if(h.carry>=1){const dmg=Math.floor(h.carry);h.carry-=dmg;round.lastHit={source:'Shock pad',sourceId:h.id,attack:'electric hazard',at:now};damaged=takeDamage(round,dmg,now)||damaged;}
  }
  return damaged;
}
