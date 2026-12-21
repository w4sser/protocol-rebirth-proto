// Walking choices, always-live current beam and loud hold-to-hack terminals.
import '../data/raid-depth.js?v=2.53.0';
import {generateDepthLevel,areaAt,depthDoor,applyAreaCombat,wakeArea,scaleDepthRules,placeDepthCover,combatRoomsWithCover,depthConnectorPaths,LINK_WIDTH,DEPTH_CLEAR_WIDTH,DEPTH_COVER_LANE_HALF,DEPTH_EXTRACT_COVER_CLEAR,ARCH_LINK_WIDTH} from './depth-level.js?v=2.53.0';
import {timeoutRound,extractDepthZone} from './round.js?v=2.53.0';
import {rarityOf} from './rarity.js?v=2.53.0';
import {buildInfiltrateLevel} from './infiltrate-level.js?v=2.53.0';
import './infiltrate-level2.js?v=2.53.0';
import './infiltrate-level3.js?v=2.53.0';
import {DEAD_AIR_LEVEL} from './dead-air-level.js?v=2.53.0';
import {createStealth} from './stealth.js?v=2.53.0';
import {createGadgets} from './infiltrate-gadgets.js?v=2.53.0';

export const DEPTH=globalThis.DATA.raidDepth;
export {generateDepthLevel,areaAt,depthDoor,applyAreaCombat,wakeArea,scaleDepthRules,placeDepthCover,combatRoomsWithCover,depthConnectorPaths,LINK_WIDTH,DEPTH_CLEAR_WIDTH,DEPTH_COVER_LANE_HALF,DEPTH_EXTRACT_COVER_CLEAR,ARCH_LINK_WIDTH};

// PRB-9 (28 Nov 2026): Depth Raid is the default Bunker raid. Default ON for a normal (non-FTUE,
// non-intro, non-big-level) Bunker raid; every other area/mode keeps the old Node Raid default.
// ?depth=0 is the one override, forcing Node Raid through on Bunker for old debug links/tests;
// ?depth=1 still forces it on anywhere (but never during FTUE/intro, which never read the override
// either). Pure predicate: nodspel/game.mjs reads AREA_SEL, launch.ftue/launch.intro,
// isBigLevelMode() and the depth query and passes them in; no DOM, no URL parsing here.
export function depthModeEnabled({area,ftue,intro,big,depthParam}={}){
  if(ftue||intro)return false;
  if(depthParam==='0')return false;
  if(depthParam==='1')return true;
  return area==='bunker'&&!big;
}

// Infiltrate has no area clock; a long deadline keeps depth-raid.js's timeout path unreachable in practice.
export const INFIL_NO_CLOCK_MS=60*60*1000;
export function createDepthState(now){
  const zone=1,zoneDurationMs=DEPTH.zoneTimerMs[zone-1];
  return {zone,zoneDurationMs,zoneDeadline:now+zoneDurationMs,zoneRemainingMs:zoneDurationMs,
    phase:'combat',extractOpen:true,extracting:null,clearedZones:[],z3ClearBonus:0,lastStepAt:now};
}

// Called once per raid right after createRound (same spot initFtueRound/initEquip run from).
// Replaces the L1-only map with the stitched 3-area bunker so GO DEEPER never calls loadLevel().
export function initDepthRound(round,enabled,now,opts={}){
  if(!enabled){round.depth=null;return null;}
  // Prefer the explicit area (nodspel/game.mjs passes AREA_SEL). Fall back to the L1 map
  // createRound already built via setArea(), so ?area=archipelago&depth=1 cannot silently
  // restitch a bunker Depth Raid when the caller forgets opts.area (PRB-12 PR1 follow-up).
  const area=opts.area??round.level?.area??(round.level?.archipelago?'archipelago':'bunker');
  // PRB-14: ?mode=infiltrate swaps the stitched 3-area map for one fixed hand-authored floor (one area, no
  // area clock -- the stealth alarm owns the only timer, see nodspel/stealth.js).
  // DEAD AIR (?mode=deadair): the authored vertical-slice floor, registered in the same floor registry.
  const level=opts.deadAir?buildInfiltrateLevel(round.seed,DEAD_AIR_LEVEL):opts.infiltrate?buildInfiltrateLevel(round.seed,opts.infilLevel??1,opts.infilStyle):generateDepthLevel(round.seed,{area,hard:opts.hard??round.hard,completedRaids:round.completedRaids,ftue:!!round.ftue});
  round.level=level;
  round.depth=createDepthState(now);
  // DEAD AIR shares the authored-floor HUD (objective line, guide, walk-in extract) but has no stealth, no
  // gadgets and no area clock: the risk is what you carry, not a timer.
  if(opts.deadAir){round.infiltrate=true;round.deadAir=true;round.deadAirVisited={};round.depth.zoneDurationMs=INFIL_NO_CLOCK_MS;round.depth.zoneDeadline=now+INFIL_NO_CLOCK_MS;round.depth.zoneRemainingMs=INFIL_NO_CLOCK_MS;}
  else if(opts.infiltrate){round.infiltrate=true;round.depth.zoneDurationMs=INFIL_NO_CLOCK_MS;round.depth.zoneDeadline=now+INFIL_NO_CLOCK_MS;round.depth.zoneRemainingMs=INFIL_NO_CLOCK_MS;round.stealth=createStealth(level,now);round.gadgets=createGadgets(level.infil);}
  round.pauseAt=null;
  activateAreaExit(round,1);
  wakeArea(level,1);
  // DEAD AIR 2: the barracks sleepers stay dormant through the area wake (dead-air.js wakes them).
  if(opts.deadAir)for(const e of level.enemies)if(e.deadAirDormant)e.sleeping=true;
  applyAreaCombat(level,1);
  return round.depth;
}

export function areaEnemies(round,zone){
  return (round.level?.enemies??[]).filter(e=>e.depthArea===zone);
}
export function areaIsCleared(round,zone=round.depth?.zone){
  if(!round?.depth||zone==null)return false;
  return areaEnemies(round,zone).every(e=>e.health<=0);
}

export function nextAreaPreview(round,nextZone){
  const enemies=(round.level?.enemies??[]).filter(e=>e.depthArea===nextZone);
  const loot=(round.level?.lootBoxes??[]).filter(b=>b.depthArea===nextZone&&b.item);
  const types=[...new Set(enemies.map(e=>e.type||e.kind||'enemy'))];
  const tiers=[...new Set(loot.map(b=>rarityOf(b.item)).filter(Boolean))];
  return {zone:nextZone,enemyCount:enemies.length,enemyTypes:types,lootCount:loot.length,lootTiers:tiers,harder:true,betterLoot:true};
}

export function activateAreaExit(round,zone){
  round.depth.extractOpen=true;
  const exit=round.level.depthExits?.[zone-1];
  if(exit)round.level.exit={...exit,r:DEPTH.extractRadius};
}

// Keep the same nodeInteraction contract used by the node hold ring, without node activation.
export function stepDepthHack(round,now,position,dt){
  const d=round.depth,door=depthDoor(round.level,d.zone);
  const terminal=round.level.nodes.find(n=>n.depthTerminal&&n.depthArea===d.zone);
  if(!terminal||!door?.locked){round.nodeInteraction=null;return null;}
  const inside=Math.hypot(position.x-terminal.x,position.z-terminal.z)<=DEPTH.hack.radius;
  const wasInside=!!terminal.hacking;
  terminal.hacking=inside;
  terminal.progress=Math.max(0,Math.min(1,(terminal.progress??0)+(inside?(wasInside?dt:0)/DEPTH.hack.holdMs:-dt/1000*DEPTH.hack.decayPerSec)));
  round.nodeInteraction=terminal.progress>0||inside?{id:terminal.id,startedAt:now-terminal.progress*DEPTH.hack.holdMs,progress:terminal.progress}:null;
  if(terminal.progress>=1){
    terminal.active=true;door.locked=false;door.openedAt=now;door.openedBy='hack';
    round.nodeInteraction=null;return 'hack-done';
  }
  if(inside&&!wasInside){
    for(const enemy of areaEnemies(round,d.zone))if(enemy.health>0&&Math.hypot(enemy.x-terminal.x,enemy.z-terminal.z)<=DEPTH.hack.noiseRadius){enemy.aggro=true;enemy.alertAt=null;}
    return 'hack-start';
  }
  return null;
}

export function clearDepthArea(round,now){
  const d=round.depth;
  // DEAD AIR has no room-clear objective: killing everything opens nothing and pays nothing.
  if(round.level?.deadAir)return false;
  if(d.clearedZones.includes(d.zone)||!areaIsCleared(round))return false;
  d.clearedZones.push(d.zone);
  round.levelsCleared=Math.max(round.levelsCleared,d.zone);
  const door=depthDoor(round.level,d.zone);
  if(door?.locked){door.locked=false;door.openedAt=now;door.openedBy='clear';}
  const terminal=round.level.nodes.find(n=>n.depthArea===d.zone&&n.depthTerminal);
  if(terminal){terminal.active=true;terminal.hacking=false;}
  round.nodeInteraction=null;
  if(DEPTH.clearCache.enabled){
    const exit=round.level.exit;
    // Clear-cache item count scales with the per-area lootScale (data/raid-depth.js) -- at least 1,
    // more on deeper areas -- on top of the DDA loot multiplier applied per-unit on pickup (round.js
    // depthLootScale), so a cleared deep area is never a worse haul than a shallower one.
    const quantity=Math.max(1,Math.round((DEPTH.lootScale?.[d.zone-1]??1)*1));
    const box={id:`depth-clear-cache-${d.zone}`,depthArea:d.zone,x:exit.cacheSpot?.x??exit.x+DEPTH.clearCache.offset,z:exit.cacheSpot?.z??exit.z,
      item:DEPTH.clearCache.items[d.zone-1],quantity,revealed:true,collected:false,clearCache:true};
    round.level.lootBoxes.push(box);d.lastClearCache=box;
  }
  return true;
}

export function enterArea(round,now,area){
  const d=round.depth;
  if(!d||round.over||area<=d.zone)return null;
  d.zone=area;d.phase='combat';d.extractOpen=true;d.extracting=null;
  round.nodeInteraction=null;d.lastStepAt=now;
  activateAreaExit(round,area);
  d.zoneDurationMs=DEPTH.zoneTimerMs[area-1];
  d.zoneDeadline=now+d.zoneDurationMs;d.zoneRemainingMs=d.zoneDurationMs;
  wakeArea(round.level,area);
  applyAreaCombat(round.level,area);
  return 'area-entered';
}


// True when the EXTRACT hatch is open and the player is inside its visible footprint
// (DEPTH.extractRadius, not the tighter RULES.exit.r=1 used by Node Raid).
export function extractRadiusOf(round){
  return round?.level?.exit?.r??DEPTH.extractRadius;
}
// Extract hold fill, 0..1: the final stand's own progress, else the short walk-in countdown.
export function depthExtractProgress(round,now){
  const x=round?.depth?.extracting;if(!x)return 0;
  return x.progress??Math.min(1,Math.max(0,(now-x.startedAt)/DEPTH.extractCountdownMs));
}
export function inDepthExtract(round,position){
  const beam=round?.level?.exit;
  if(!round?.depth?.extractOpen||!beam||!position)return false;
  return Math.hypot(position.x-beam.x,position.z-beam.z)<=extractRadiusOf(round);
}

// No depth interaction pauses combat. Area changes require the current door to be open.
export function stepDepthRaid(round,now,position){
  const d=round.depth;
  if(!d||round.over||round.pauseAt!=null)return null;
  const dt=Math.max(0,now-d.lastStepAt);d.lastStepAt=now;
  const door=depthDoor(round.level,d.zone),area=areaAt(round.level,position);
  if(door&&!door.locked&&area>d.zone){
    d.lastDoorPassed={zone:d.zone,how:door.openedBy==='keycard'?'key':door.openedBy??'key'};
    return enterArea(round,now,area);
  }
  d.phase=door&&!door.locked?'travel':'combat';
  d.zoneRemainingMs=Math.max(0,d.zoneDeadline-now);
  const cleared=clearDepthArea(round,now);
  const hack=stepDepthHack(round,now,position,dt);
  if(cleared)return 'area-cleared';
  if(hack)return hack;
  const stand=round.level?.finalStand;
  if(stand){
    // Final stand (DEAD AIR): hold the beam; leaving drains the fill instead of cancelling it.
    const inside=inDepthExtract(round,position);
    // Finale: the beam has flared; a short beat to watch it, then out.
    if(d.standFinaleAt!=null){
      if(now-d.standFinaleAt<stand.finaleMs)return null;
      d.standFinaleAt=null;d.extractCleared=false;d.earlyExtract=false;
      extractDepthZone(round,now,0,false);
      return 'zone-extracted';
    }
    if(!d.extracting&&!inside)return d.zoneRemainingMs<=0&&!d.clearedZones.includes(d.zone)?(timeoutRound(round,now),'timeout'):null;
    let started=false;
    if(!d.extracting){d.extracting={startedAt:now,progress:0};started=true;}
    const x=d.extracting;
    x.progress=Math.max(0,Math.min(1,x.progress+(inside?dt/stand.holdMs:-dt/1000*stand.decayPerSec)));
    d.standWave??=0;
    if(d.standWave<stand.waves.length&&x.progress>=stand.waves[d.standWave].at){
      // Wake the next `count` sleeping rushers of the pool at the spawns (staggered so they do not stack).
      const w=stand.waves[d.standWave++];let k=0;
      for(const e of round.level.enemies){if(k>=w.count)break;if(!e.deadAirStand||e.active!==false||e.health<=0)continue;
        const p=stand.spawns[k%stand.spawns.length],o=(k/stand.spawns.length|0)*.8;k++;
        Object.assign(e,{x:p.x+(p.x<3?-o:0),z:p.z-(p.x<3?0:o),active:true,aggro:true,spawnedAt:now});}
      d.standWaveCount=k;
      return started?'stand-started':'stand-wave';
    }
    x.inside=inside;
    if(x.progress>=1){
      // The payoff: the beam flares and drops every stand rusher still up (no kill credit, no loot).
      d.standFlare=[];
      for(const e of round.level.enemies)if(e.deadAirStand&&e.active!==false&&e.health>0){e.health=0;e.diedAt=now;d.standFlare.push(e);}
      d.extracting=null;d.standFinaleAt=now;
      return 'stand-finale';
    }
    if(x.progress<=0&&!inside){d.extracting=null;return 'extract-canceled';}
    return started?'extract-started':null;
  }
  if(inDepthExtract(round,position)){
    if(!d.extracting){d.extracting={startedAt:now};return 'extract-started';}
    if(now-d.extracting.startedAt>=DEPTH.extractCountdownMs){
      const cleared=!round.level?.deadAir&&areaIsCleared(round),complete=d.zone>=3&&cleared;
      d.earlyExtract=!cleared&&!round.level?.deadAir;d.extractCleared=cleared;d.extracting=null;
      // Extract scrap bonus scales with the area's lootScale too -- an uncleared extract (earlyExtract)
      // never reaches here, so the uncleared path still pays no clear bonus (see d.earlyExtract above).
      if(complete)d.z3ClearBonus=Math.round(DEPTH.z3ClearBonusScrap*(DEPTH.lootScale?.[d.zone-1]??1));
      extractDepthZone(round,now,cleared?d.zone:0,complete);
      return complete?'zone3-complete':'zone-extracted';
    }
  }else if(d.extracting){d.extracting=null;return 'extract-canceled';}
  if(!d.clearedZones.includes(d.zone)&&d.zoneRemainingMs<=0){timeoutRound(round,now);return 'timeout';}
  return null;
}
