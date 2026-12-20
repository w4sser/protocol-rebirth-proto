// DEAD AIR runtime (pure: no DOM, no three). Watches the authored floor each frame and returns events for
// game.mjs to show (notices, BIT lines) and to log (run-log telemetry, docs/dead-air.md section 10).
// It never changes combat, with one exception: the barracks wake (DEAD AIR 2). It also drops the turret's wreck cache. The generator -> turret shield
// link lives in round.js (enemy.powers), drums in combat/round, extraction in depth-raid.js.
import '../data/raid-dead-air.js?v=2.47.0';
import {infilAreaAt} from './infiltrate-level.js?v=2.47.0';

const DA=globalThis.DATA.raidDeadAir;
const NEAR_TURRET=9,NEAR_GENERATOR=6;

export function createDeadAirTrack(){
  return {room:null,enteredAt:0,tapeSeen:false,tapeTaken:false,turretSeen:false,generatorSeen:false,powerCut:false,turretDown:false,
    empAt:-Infinity,drumsGone:new Set(),pickupAt:null,barracksAwake:false,overload:false};
}
const dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);

export function stepDeadAir(round,track,position,now){
  const out=[],level=round?.level;
  if(!level?.deadAir||!position)return out;
  // Hero-room entry and visit duration (corridors count as "between rooms": they end a visit, start none).
  const here=infilAreaAt(position);
  const room=level.rooms.some(r=>r.id===here)?here:null;
  if(room!==track.room){
    if(track.room)out.push({type:'room-exit',room:track.room,ms:Math.max(0,now-track.enteredAt),hero:level.mission.heroRooms.includes(track.room)});
    if(room){
      const first=!round.deadAirVisited?.[room];
      (round.deadAirVisited??={})[room]=true;
      out.push({type:'room-enter',room,first,hero:level.mission.heroRooms.includes(room)});
    }
    track.room=room;track.enteredAt=now;
  }
  // Environmental clues: shown once per raid, kept as observations (never banked as loot).
  for(const clue of level.mission.clues){
    if(round.deadAirClues?.includes(clue.id)||dist(position,clue)>DA.clueRadius)continue;
    (round.deadAirClues??=[]).push(clue.id);
    out.push({type:'clue',id:clue.id,text:clue.text,room:clue.room});
  }
  const tape=level.lootBoxes.find(b=>b.missionItem);
  if(tape&&!track.tapeSeen&&!tape.collected&&dist(position,tape)<=DA.seenRadius){track.tapeSeen=true;out.push({type:'tape-seen'});}
  if(!track.tapeTaken&&round.missionItems?.includes(DA.missionItem)){track.tapeTaken=true;out.push({type:'tape-taken',room});}
  const turret=level.enemies.find(e=>e.deadAirTurret),gen=level.enemies.find(e=>e.deadAirGenerator);
  if(turret&&!track.turretSeen&&turret.health>0&&dist(position,turret)<=NEAR_TURRET){track.turretSeen=true;out.push({type:'turret-seen'});}
  if(gen&&!track.generatorSeen&&gen.health>0&&dist(position,gen)<=NEAR_GENERATOR){track.generatorSeen=true;out.push({type:'generator-seen'});}
  if(!track.powerCut&&round.powerCut){track.powerCut=true;out.push({type:'power-cut',turretAlive:!!(turret&&turret.health>0)});}
  // An EMP (tools.js) parks the turret's shield for its stun: a tactical solution worth logging once per use.
  if(turret&&turret.health>0&&!round.powerCut&&now<(turret.shieldDownUntil??0)&&(turret.shieldDownUntil??0)!==track.empAt){track.empAt=turret.shieldDownUntil;out.push({type:'turret-emp'});}
  for(const d of level.barrels??[])if(d.active&&!track.drumsGone.has(d.id)){track.drumsGone.add(d.id);out.push({type:'drum',id:d.id,patrolsLeft:level.enemies.filter(e=>e.encounter==='patrol'&&e.health>0).length});}
  if(turret&&!track.overload&&turret.overloaded&&turret.health>0){track.overload=true;out.push({type:'turret-overload'});}
  if(turret&&!track.turretDown&&turret.health<=0){
    track.turretDown=true;
    const how=round.powerCut?'power-cut':now<track.empAt?'emp':level.barrels?.some(d=>d.active&&now-(d.explodedAt??-Infinity)<600)?'drum':'flank';
    out.push({type:'turret-down',how});
    // The boss reward: its seeded wreck cache drops where it stood (picked up in game.mjs's mid-raid loot sync).
    if(level.deadAirTurretDrop){const box=level.deadAirTurretDrop;level.deadAirTurretDrop=null;level.lootBoxes.push(box);out.push({type:'turret-drop',item:box.item});}
  }
  // The high-risk salvage: the recording leaving its spindle (or a shot at a sleeper) wakes the barracks
  // drones; only the recording releases the strongboxes. Once per raid.
  if(!track.barracksAwake){
    const sleepers=level.enemies.filter(e=>e.deadAirDormant);
    const hit=sleepers.some(e=>e.health<(e.maxHealth??e.health)||e.aggro);
    if(sleepers.length&&(track.tapeTaken||hit)){
      track.barracksAwake=true;
      for(const e of sleepers)if(e.health>0){e.sleeping=false;e.alertAt=null;}
      out.push({type:'barracks-wake',reason:track.tapeTaken?'tape':'hit'});
    }
  }
  if(track.tapeTaken&&level.deadAirStrongboxes?.length){
    const boxes=level.deadAirStrongboxes.splice(0);level.lootBoxes.push(...boxes);
    out.push({type:'strongbox-released',count:boxes.length});
  }
  const p=round.lastBagPickup;
  if(p&&p!==track.pickupAt){track.pickupAt=p;out.push({type:'pickup',item:p.item,room:p.room??room??null});}
  return out;
}
