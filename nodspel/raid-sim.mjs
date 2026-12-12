// Headless raid simulation (multiplayer groundwork, step 1 of docs/multiplayer-plan.md).
// Composes the existing pure raid modules into ONE fixed-tick step that takes input commands and
// owns its own clock: no DOM, no Three.js, no wall time, no Math.random. It is what a server will
// run, and what game.mjs will call instead of its inline frame logic once the two are merged
// (step 1b). Until then game.mjs is untouched and this file is not loaded by the browser.
//
// Player state lives in sim.players[] (position, aim, weapon, dash). Health, bag and gear are still
// on `round` (single-player shape); moving them per player is step 1c. Only players[0] is simulated.
import {setArea} from './levels.js?v=2.28.125';
import {RULES} from './levels.js?v=2.28.125';
import {createRound,tickRound,collectLoot,stepDoors,stepNodeInteraction,enterExit,exitIsOpen,doorSolids,initEquip} from './round.js?v=2.28.125-ftue-opening-v1';
import {createCombat,stepCombat,stepHazards} from './combat.js?v=2.28.125-ftue-opening-v1';
import {createWeapon,fireAimedWeapon,stepWeapon,playerDisplaced} from './weapon.js?v=2.28.125-ftue-opening-v1';
import {moveWithActors} from './physics.mjs?v=2.28.125-organic-v2';
import {createDash,startDash,stepDash} from './dash.js?v=2.28.125';
import {houseSolids,stepHouse,doorAssist} from './house.js?v=2.28.125';
import {stepTools} from './tools.js?v=2.28.125';
import {speedMultiplier,stepStakes} from './stakes.js?v=2.28.125-ftue-opening-v1';
import {roomAt,dashInterval} from './perks.js?v=2.28.125';
import {safeSpawn} from './spawn.js?v=2.28.125';
import {initDepthRound,stepDepthRaid} from './depth-raid.js?v=2.28.125';

export const TICK_HZ=30;
export const TICK_MS=1000/TICK_HZ;
const MOVE_DEADZONE=.12;

// Input command for one player and one tick. All directions are world-space (x,z); the client turns
// stick/screen input into world space before sending.
//   move: {x,z} length 0..1   aim: {x,z} unit (optional, keeps the last aim)
//   fire: bool   tap: bool (tap-to-fire auto aim)   dash: bool
export const emptyInput=()=>({move:{x:0,z:0},aim:null,fire:false,tap:false,dash:false});

export function createRaidSim({seed,area='bunker',depth=true,stats,context={},startMs=0}={}){
  setArea(area);
  const round=createRound(String(seed),startMs,stats,context);
  initDepthRound(round,depth,startMs,{area});
  initEquip(round,{});
  const weapon=createWeapon(RULES.loadout.ammo);
  round.weaponState=weapon;
  const player={id:'p1',position:safeSpawn(round.level),aim:{x:0,z:-1},walkDirection:{x:0,z:-1},weapon,dash:createDash(),moving:false};
  const sim={tick:0,now:startMs,startMs,round,combat:createCombat(round.level,startMs),players:[player],events:[],solids:[],playerSolids:[]};
  refreshSolids(sim);
  return sim;
}

// Same solid set as game.mjs setCollisions().
export function refreshSolids(sim){
  const {round}=sim,level=round.level;
  const solids=[...level.walls,...level.boxes,...houseSolids(level),...doorSolids(level),...(level.shelves??[]).map(s=>s.collider)];
  if(!round.depth&&!exitIsOpen(round))solids.push({x:level.exit.x,z:level.exit.z,w:2,d:.22});
  for(const n of level.nodes??[])solids.push({x:n.x,z:n.z,w:1.4,d:1.4});
  sim.solids=solids;sim.playerSolids=solids;
  return solids;
}

// Advance the raid by exactly one tick. `inputs` is an array aligned with sim.players.
// Order mirrors game.mjs frameInner so the two can be merged without changing feel.
export function stepRaidSim(sim,inputs=[]){
  const {round,combat}=sim,p=sim.players[0],input=inputs[0]??emptyInput();
  sim.events.length=0;
  if(round.over)return sim;
  sim.tick++;sim.now=sim.startMs+Math.round(sim.tick*TICK_MS);
  const clock=sim.now,dt=TICK_MS/1000,level=round.level;
  round.gameNow=clock;
  tickRound(round,clock);
  if(round.over){sim.events.push({type:'over',reason:round.reason});return sim;}

  // Movement
  const before={x:p.position.x,z:p.position.z},dashing=p.dash.remaining>0;
  const mx=input.move?.x??0,mz=input.move?.z??0,magnitude=Math.hypot(mx,mz);
  if(input.dash){
    const direction=magnitude>MOVE_DEADZONE?{x:mx/magnitude,z:mz/magnitude}:p.walkDirection;
    if(startDash(p.dash,direction,clock,dashInterval(round,round.stats.dashCooldownMs)))round.telemetry.dashes++;
  }
  if(magnitude>MOVE_DEADZONE){
    const scale=Math.min(1,magnitude)/magnitude;
    const delta=doorAssist(level.house,p.position,{x:mx*scale,z:mz*scale});
    p.walkDirection={x:mx/magnitude,z:mz/magnitude};
    if(p.dash.remaining===0){
      const speed=round.stats.speed*speedMultiplier(round);
      p.position=moveWithActors(p.position,{x:delta.x*speed*dt,z:delta.z*speed*dt},level.enemies,sim.playerSolids,level.floors,RULES.playerRadius);
    }
  }
  p.moving=playerDisplaced(before,p.position);
  const beforeDash={x:p.position.x,z:p.position.z};
  p.position=stepDash(p.dash,p.position,dt,level.enemies,sim.playerSolids,level.floors);
  p.moving=p.moving||playerDisplaced(beforeDash,p.position);
  round.telemetry.distanceM+=Math.hypot(p.position.x-before.x,p.position.z-before.z);
  const room=roomAt(level,p.position);if(room>=0)round.currentRoom=room;

  // Aim and fire
  if(input.aim&&(input.aim.x||input.aim.z)){const l=Math.hypot(input.aim.x,input.aim.z);p.aim={x:input.aim.x/l,z:input.aim.z/l};}
  if(input.fire||input.tap){
    round.shooter=p.position;
    const shot=fireAimedWeapon(p.weapon,round,p.position,p.aim,clock,sim.playerSolids,p.moving,!!input.tap);
    round.shooter=null;
    if(shot)sim.events.push({type:'shot',player:p.id,id:shot.id,x:shot.x,z:shot.z,dx:shot.dx,dz:shot.dz});
  }
  round.shooter=p.position;stepWeapon(p.weapon,round,clock,dt,sim.playerSolids);round.shooter=null;

  // World interaction
  if(collectLoot(round,p.position,clock,p.weapon)&&round.lastBagPickup?.at===clock)sim.events.push({type:'pickup',player:p.id,item:round.lastBagPickup.item});
  if(stepDoors(round,p.position,clock)){refreshSolids(sim);sim.events.push({type:'door'});}
  if(!round.depth)stepNodeInteraction(round,p.weapon,p.position,clock,sim.solids);
  if(stepHouse(level,p.position,clock,round.stats.searchMult).changed)refreshSolids(sim);

  // Enemies, tools, hazards
  const hpBefore=round.health+(round.shield??0);
  round.playerMoving=p.moving;
  stepCombat(round,combat,p.position,clock,dt,sim.playerSolids,p.dash);
  stepTools(round,clock);
  stepHazards(round,p.position,clock,dt,p.dash);
  refreshSolids(sim);
  const hpAfter=round.health+(round.shield??0);
  if(hpAfter<hpBefore)sim.events.push({type:'damage',player:p.id,amount:hpBefore-hpAfter});
  if(round.hitFeels?.length){for(const f of round.hitFeels)sim.events.push({type:f.kind==='hit'?'hit':'kill',x:f.x,z:f.z,enemy:f.type});round.hitFeels=[];}
  if(!round.over){const {spawned}=stepStakes(round,clock,p.position,round.currentRoom,null);if(spawned.length)sim.events.push({type:'spawn',ids:spawned.map(e=>e.id)});}

  // Extraction
  if(!round.over){
    if(round.depth){const res=stepDepthRaid(round,clock,p.position);if(res){sim.events.push({type:'depth',result:res});refreshSolids(sim);}}
    else{const res=enterExit(round,p.position,clock);if(res==='next'){sim.combat=createCombat(round.level,clock);p.position=safeSpawn(round.level);refreshSolids(sim);}if(res)sim.events.push({type:'exit',result:res});}
  }
  if(round.over)sim.events.push({type:'over',reason:round.reason});
  return sim;
}

// Compact, order-stable digest of everything gameplay-relevant. Two sims fed the same seed and the
// same inputs must produce the same digest on every tick: that is the contract a server relies on.
export function simDigest(sim){
  const {round}=sim,r=n=>Math.round(n*1e4)/1e4;
  return JSON.stringify({
    t:sim.tick,over:round.over,reason:round.reason,hp:round.health,sh:round.shield,rem:round.remainingMs,
    zone:round.depth?.zone??null,lvl:round.level.number??null,killed:round.enemiesDefeated,bag:round.bag,
    p:sim.players.map(p=>[r(p.position.x),r(p.position.z),r(p.aim.x),r(p.aim.z),p.weapon.projectiles.length,r(p.dash.remaining)]),
    e:round.level.enemies.map(e=>[e.id,r(e.x),r(e.z),e.health,e.aggro?1:0]),
    shots:sim.combat.projectiles.length,
    loot:(round.level.lootBoxes??[]).map(l=>l.collected?1:0).join(''),
  });
}
