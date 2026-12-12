// Headless raid simulation (docs/multiplayer-plan.md). The co-op server runs this; nothing here
// touches the DOM, Three.js, wall time or Math.random. One call to stepRaidSim advances the raid by
// one fixed tick from the players' input commands.
//
// Raid state shared by everyone (level, enemies, doors, depth progress, clock) lives on sim.round.
// Each player has their own health, bag, gear and result: player.view is a round-shaped object that
// reads and writes those per-player fields on the player and everything else on the shared round,
// so the existing single-player rules (takeDamage, collectLoot, hitEnemy ...) work per player
// unchanged. Single-player game.mjs does not use this file yet (plan step 1b).
import {setArea,setHard,setLevelMode,setQuestLoot,setScouted,setGuaranteeLoot,RULES,hazardState} from './levels.js?v=2.28.125';
import {createRound,tickRound,timeoutRound,takeDamage,collectLoot,stepDoors,doorSolids,initEquip,useHealthKit,extractDepthZone,abandonRound} from './round.js?v=2.28.125-ftue-opening-v1';
import {createCombat,stepCombat} from './combat.js?v=2.28.125-ftue-opening-v1';
import {createWeapon,fireAimedWeapon,stepWeapon,playerDisplaced} from './weapon.js?v=2.28.125-ftue-opening-v1';
import {moveWithActors} from './physics.mjs?v=2.28.125-organic-v2';
import {createDash,startDash,stepDash,dashInvulnerable} from './dash.js?v=2.28.125';
import {houseSolids,stepHouse,doorAssist} from './house.js?v=2.28.125';
import {stepTools} from './tools.js?v=2.28.125';
import {speedMultiplier,stepStakes} from './stakes.js?v=2.28.125-ftue-opening-v1';
import {roomAt,dashInterval} from './perks.js?v=2.28.125';
import {safeSpawn} from './spawn.js?v=2.28.125';
import {emptyBag} from './raid.js?v=2.28.125';
import {stripStartWing} from './start-room.js?v=2.28.125';
import {initDepthRound,stepDepthHack,clearDepthArea,enterArea,areaIsCleared,inDepthExtract,depthDoor,areaAt,DEPTH} from './depth-raid.js?v=2.28.125';

export const TICK_HZ=30;
export const TICK_MS=1000/TICK_HZ;
export const MOVE_DEADZONE=.12;
// Every client and the server must build the same level from the seed, so co-op raids always use
// this fixed launch context instead of each player's own progress.
export const COOP_CONTEXT=Object.freeze({completedRaids:20,intro:false,ftue:false});

// Input command for one player and one tick. Directions are world-space (x,z).
//   move: {x,z} length 0..1   aim: {x,z} (optional, keeps the last aim)
//   fire / tap (auto-aim shot) / dash / heal (use a medkit): one-shot booleans
export const emptyInput=()=>({move:{x:0,z:0},aim:null,fire:false,tap:false,dash:false,heal:false});

// Fields that belong to one player. Anything not listed is shared raid state.
export const PLAYER_KEYS=Object.freeze(['over','reason','health','maxHealth','shield','maxShield','armorState','stats','bag','bagCapacity','backpack',
  'backpackCapacity','backpackWeaponStates','backpackArmorStates','equip','kit','kitPicked','kitFull','weaponState','tool','extracted','lost','exitLoot','cleared',
  'telemetry','lastHit','lastDamageAt','lastDamageEvent','lastPickup','lastBagPickup','lastEquip','bagFull','gearOffer','weaponOffer','gearConsumed','lootBonusCarry',
  'shooter','playerMoving','currentRoom','healBudgetLow','healBudgetEmpty','earlyExtract','extractCleared','z3ClearBonus']);
const OWN=new Set(PLAYER_KEYS);
function playerView(round,own){
  return new Proxy(round,{
    get(target,key){if(key==='over')return !!own.over||target.over;if(key==='reason')return own.reason??target.reason;return OWN.has(key)?own[key]:target[key];},
    set(target,key,value){if(OWN.has(key))own[key]=value;else target[key]=value;return true;},
    has(target,key){return OWN.has(key)?key in own:key in target;},
  });
}

// Restores the level generator's module-level switches to the co-op defaults. Level generation is
// synchronous, so calling this right before building a raid is safe with many rooms on one server.
export function applyCoopLevelDefaults(area){setArea(area);setHard(false);setLevelMode('small');setQuestLoot(null);setScouted([]);setGuaranteeLoot(null);}

export function createRaidSim({seed,area='bunker',players=[{id:'p1',name:'OP-01'}],startMs=0}={}){
  applyCoopLevelDefaults(area);
  const round=createRound(String(seed),startMs,undefined,COOP_CONTEXT);
  initDepthRound(round,true,startMs,{area});
  // Same level edits game.mjs loadLevel makes before building the world: shock pads are cut, and the
  // wing the squad starts in holds no enemies (Robert, Dec 2026).
  round.level.hazards=[];round.level.junctions=[];stripStartWing(round.level);
  const count=Math.max(1,Math.min(RULES.coop.maxPlayers,players.length));
  scaleEnemiesForSquad(round.level,count);
  const start=safeSpawn(round.level),sim={tick:0,now:startMs,startMs,seed:String(seed),area,round,combat:null,players:[],events:[],solids:[],hazardCarry:new Map()};
  refreshSolids(sim);
  for(let i=0;i<count;i++){
    const base=RULES.playerStats.base,own={over:false,reason:null,stats:{...base},health:base.maxHealth,maxHealth:base.maxHealth,
      shield:Math.max(0,Math.round(base.shield||0)),maxShield:Math.max(0,Math.round(base.shield||0)),bagCapacity:round.bagCapacity,bag:emptyBag(),extracted:emptyBag(),lost:emptyBag(),
      backpack:[],backpackWeaponStates:[],equip:{weapon:null,armor:null},kit:{medkit:Math.min(RULES.kitMax.medkit,RULES.coop.startMedkits)},
      telemetry:{distanceM:0,dashes:0,holdNodes:0,damageTaken:0,medkitsUsed:0}};
    const view=playerView(round,own);
    initEquip(view,{});
    const weapon=createWeapon(RULES.loadout.ammo);own.weaponState=weapon;
    const angle=i/count*Math.PI*2,ring=count>1?RULES.coop.spawnRingRadius:0;
    const position=moveWithActors(start,{x:Math.sin(angle)*ring,z:Math.cos(angle)*ring},[],sim.solids,round.level.floors,RULES.playerRadius);
    sim.players.push({id:players[i].id??`p${i+1}`,name:players[i].name??`OP-0${i+1}`,index:i,own,view,position:{x:position.x,z:position.z},aim:{x:0,z:-1},walkDirection:{x:0,z:-1},
      weapon,dash:createDash(),moving:false,extracting:null});
  }
  round.coop=sim.players;
  sim.combat=createCombat(round.level,startMs);
  return sim;
}

// Enemy health grows with squad size (data/raid-coop.js). Applied once, to every area of the raid.
export function scaleEnemiesForSquad(level,count){
  const mul=1+(count-1)*RULES.coop.enemyHealthPerExtraPlayer;if(mul===1)return;
  for(const e of level.enemies){if(!(e.health>0))continue;e.health=Math.max(1,Math.round(e.health*mul));if(e.maxHealth!=null)e.maxHealth=Math.max(1,Math.round(e.maxHealth*mul));}
}

// Same solid set as game.mjs setCollisions() in Depth Raid.
export function refreshSolids(sim){
  const level=sim.round.level;
  sim.solids=[...level.walls,...level.boxes,...houseSolids(level),...doorSolids(level),...(level.shelves??[]).map(s=>s.collider)];
  return sim.solids;
}

export const alivePlayers=sim=>sim.players.filter(p=>!p.view.over);

function emit(sim,event){sim.events.push(event);}

// Advance the raid by exactly one tick. inputs: array aligned with sim.players (missing = idle).
export function stepRaidSim(sim,inputs=[]){
  const {round}=sim;
  sim.events.length=0;
  if(round.over)return sim;
  sim.tick++;sim.now=sim.startMs+Math.round(sim.tick*TICK_MS);
  const clock=sim.now,dt=TICK_MS/1000,level=round.level;
  tickRound(round,clock);
  const healthBefore=sim.players.map(p=>p.own.health+(p.own.shield??0)),overBefore=sim.players.map(p=>!!p.own.over);
  for(const p of sim.players){
    if(p.view.over)continue;
    const input=inputs[p.index]??emptyInput(),view=p.view;
    sim.actor=p.id; // sounds raised while this player acts belong to them (server audio routing)
    // Movement
    const before={x:p.position.x,z:p.position.z};
    const mx=input.move?.x??0,mz=input.move?.z??0,magnitude=Math.hypot(mx,mz);
    if(input.dash){
      const direction=magnitude>MOVE_DEADZONE?{x:mx/magnitude,z:mz/magnitude}:p.walkDirection;
      if(startDash(p.dash,direction,clock,dashInterval(view,view.stats.dashCooldownMs))){view.telemetry.dashes++;emit(sim,{type:'dash',player:p.id});}
    }
    if(magnitude>MOVE_DEADZONE){
      const scale=Math.min(1,magnitude)/magnitude,delta=doorAssist(level.house,p.position,{x:mx*scale,z:mz*scale});
      p.walkDirection={x:mx/magnitude,z:mz/magnitude};
      if(p.dash.remaining===0){
        const speed=view.stats.speed*speedMultiplier(view);
        Object.assign(p.position,moveWithActors(p.position,{x:delta.x*speed*dt,z:delta.z*speed*dt},level.enemies,sim.solids,level.floors,RULES.playerRadius));
      }
    }
    p.moving=playerDisplaced(before,p.position);
    const beforeDash={x:p.position.x,z:p.position.z};
    Object.assign(p.position,stepDash(p.dash,p.position,dt,level.enemies,sim.solids,level.floors));
    p.moving=p.moving||playerDisplaced(beforeDash,p.position);
    view.playerMoving=p.moving;
    view.telemetry.distanceM+=Math.hypot(p.position.x-before.x,p.position.z-before.z);
    const room=roomAt(level,p.position);if(room>=0)view.currentRoom=room;
    // Aim, fire, heal
    if(input.aim&&(input.aim.x||input.aim.z)){const l=Math.hypot(input.aim.x,input.aim.z);p.aim={x:input.aim.x/l,z:input.aim.z/l};}
    if(input.fire||input.tap){
      view.shooter=p.position;
      const shot=fireAimedWeapon(p.weapon,view,p.position,p.aim,clock,sim.solids,p.moving,!!input.tap);
      view.shooter=null;
      emit(sim,shot?{type:'shot',player:p.id,x:shot.x,z:shot.z,dx:shot.dx,dz:shot.dz}:{type:'dry',player:p.id});
    }
    view.shooter=p.position;stepWeapon(p.weapon,view,clock,dt,sim.solids);view.shooter=null;
    if(input.heal&&useHealthKit(view,clock))emit(sim,{type:'heal',player:p.id});
    // World interaction
    if(collectLoot(view,p.position,clock,p.weapon)&&view.lastBagPickup?.at===clock)emit(sim,{type:'pickup',player:p.id,item:view.lastBagPickup.item});
    if(stepDoors(view,p.position,clock)){refreshSolids(sim);emit(sim,{type:'door'});}
    if(stepHouse(level,p.position,clock,view.stats.searchMult).changed)refreshSolids(sim);
  }
  sim.actor=null;
  // Enemies, tools, hazards (enemy shots and blasts pick their own victims among the living)
  stepCombat(round,sim.combat,null,clock,dt,sim.solids,null);
  stepTools(round,clock);
  stepHazardsCoop(sim,clock,dt);
  refreshSolids(sim);
  if(round.hitFeels?.length){for(const f of round.hitFeels)emit(sim,{type:'feel',kind:f.kind,x:f.x,z:f.z,enemy:f.type});round.hitFeels=[];}
  const lead=alivePlayers(sim)[0];
  if(lead){const {spawned}=stepStakes(lead.view,clock,lead.position,lead.view.currentRoom,null);if(spawned.length)emit(sim,{type:'spawn',ids:spawned.map(e=>e.id)});}
  stepDepthCoop(sim,clock);
  for(const p of sim.players){
    const after=p.own.health+(p.own.shield??0);
    if(after<healthBefore[p.index])emit(sim,{type:'damage',player:p.id,amount:healthBefore[p.index]-after});
    if(p.own.over&&!overBefore[p.index])emit(sim,{type:'player-over',player:p.id,reason:p.own.reason});
  }
  if(sim.players.every(p=>p.own.over)){
    const reasons=sim.players.map(p=>p.own.reason);
    round.over=true;round.reason=reasons.includes('complete')?'complete':reasons.includes('extract')?'extract':reasons[0];
    emit(sim,{type:'over',reason:round.reason});
  }
  return sim;
}

// Shock pads hurt each player standing on a live one, each with their own damage carry.
function stepHazardsCoop(sim,now,dt){
  const hazards=sim.round.level.hazards;if(!hazards?.length)return;
  for(const p of sim.players){
    if(p.view.over)continue;
    for(const h of hazards){
      const state=hazardState(h,now),key=p.id+':'+h.id;
      if((state!=='on'&&state!=='overload')||Math.abs(p.position.x-h.x)>h.w/2||Math.abs(p.position.z-h.z)>h.d/2||dashInvulnerable(p.dash,now)){sim.hazardCarry.delete(key);continue;}
      const carry=(sim.hazardCarry.get(key)??0)+(h.dps??RULES.hazard.damagePerSecond)*dt,dmg=Math.floor(carry);
      sim.hazardCarry.set(key,carry-dmg);
      if(dmg>=1){p.view.lastHit={source:'Shock pad',sourceId:h.id,attack:'electric hazard',at:now};takeDamage(p.view,dmg,now);}
    }
  }
}

// Depth Raid progress for a squad (mirrors depth-raid.js stepDepthRaid): the door opens for everyone,
// anyone can hold the hack, and each player extracts on their own by standing in the beam.
function stepDepthCoop(sim,now){
  const {round}=sim,d=round.depth,living=alivePlayers(sim);
  if(!d||round.over||!living.length)return;
  const dt=Math.max(0,now-d.lastStepAt);d.lastStepAt=now;
  const door=depthDoor(round.level,d.zone);
  if(door&&!door.locked)for(const p of living){
    const area=areaAt(round.level,p.position);
    if(area>d.zone){
      d.lastDoorPassed={zone:d.zone,how:door.openedBy==='keycard'?'key':door.openedBy??'key'};
      enterArea(round,now,area);for(const q of sim.players)q.extracting=null;
      refreshSolids(sim);emit(sim,{type:'depth',result:'area-entered',zone:d.zone,player:p.id});return;
    }
  }
  d.phase=door&&!door.locked?'travel':'combat';
  d.zoneRemainingMs=Math.max(0,d.zoneDeadline-now);
  if(clearDepthArea(round,now)){refreshSolids(sim);emit(sim,{type:'depth',result:'area-cleared',zone:d.zone});}
  const terminal=round.level.nodes.find(n=>n.depthTerminal&&n.depthArea===d.zone);
  if(terminal){
    let hacker=living[0],best=Infinity;
    for(const p of living){const k=Math.hypot(p.position.x-terminal.x,p.position.z-terminal.z);if(k<best){best=k;hacker=p;}}
    const hack=stepDepthHack(round,now,hacker.position,dt);
    if(hack){if(hack==='hack-done')refreshSolids(sim);emit(sim,{type:'depth',result:hack,zone:d.zone,player:hacker.id});}
  }
  for(const p of living){
    if(inDepthExtract(round,p.position)){
      if(!p.extracting){p.extracting={startedAt:now};emit(sim,{type:'depth',result:'extract-started',player:p.id});}
      else if(now-p.extracting.startedAt>=DEPTH.extractCountdownMs){
        const cleared=areaIsCleared(round),complete=d.zone>=3&&cleared;
        p.view.earlyExtract=!cleared;p.view.extractCleared=cleared;p.extracting=null;
        if(complete)p.view.z3ClearBonus=Math.round(DEPTH.z3ClearBonusScrap*(DEPTH.lootScale?.[d.zone-1]??1));
        extractDepthZone(p.view,now,cleared?d.zone:0,complete);
        emit(sim,{type:'depth',result:complete?'zone3-complete':'zone-extracted',player:p.id});
      }
    }else if(p.extracting){p.extracting=null;emit(sim,{type:'depth',result:'extract-canceled',player:p.id});}
  }
  if(!d.clearedZones.includes(d.zone)&&d.zoneRemainingMs<=0){
    for(const p of alivePlayers(sim))timeoutRound(p.view,now);
    emit(sim,{type:'depth',result:'timeout'});
  }
}

// A player who leaves for good loses what they carry, like abandoning a solo raid.
export function removePlayer(sim,id){
  const p=sim.players.find(q=>q.id===id);if(!p||p.view.over)return false;
  return abandonRound(p.view,sim.now);
}

// Compact, order-stable digest of everything gameplay-relevant. Two sims fed the same seed and the
// same inputs must produce the same digest on every tick.
export function simDigest(sim){
  const {round}=sim,r=n=>Math.round(n*1e4)/1e4;
  return JSON.stringify({
    t:sim.tick,over:round.over,reason:round.reason,zone:round.depth?.zone??null,killed:round.enemiesDefeated,
    p:sim.players.map(p=>[r(p.position.x),r(p.position.z),r(p.aim.x),r(p.aim.z),p.own.health,p.own.shield,p.own.over?p.own.reason:0,p.weapon.projectiles.length,r(p.dash.remaining),p.own.bag]),
    e:round.level.enemies.map(e=>[e.id,r(e.x),r(e.z),e.health,e.aggro?1:0,e.targetPlayer??0]),
    shots:sim.combat.projectiles.length,
    loot:(round.level.lootBoxes??[]).map(l=>l.collected?1:0).join(''),
  });
}

// Short fingerprint of the generated level. Client and server compare it before a raid starts, so a
// version mismatch shows a clear message instead of a desynced world.
export function levelFingerprint(level){
  let h=2166136261;const feed=n=>{h=Math.imul(h^Math.round(n*100),16777619);};
  for(const e of level.enemies){feed(e.x);feed(e.z);}
  for(const w of level.walls){feed(w.x);feed(w.z);feed(w.w);feed(w.d);}
  for(const b of level.lootBoxes??[]){feed(b.x);feed(b.z);}
  feed(level.enemies.length);feed(level.walls.length);
  return (h>>>0).toString(16);
}
