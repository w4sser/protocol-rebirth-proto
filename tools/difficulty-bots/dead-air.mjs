// Headless DEAD AIR difficulty bot (docs/difficulty-bots.md): plays the authored raid with the real combat code.
// Route: Workshop generator, recording, exit, final stand. It fights whatever it can see. Use it to compare two versions of the
// tuning, not as a prediction of a real player: it has no cover-seeking, no tools, no perks and no BIT healing.
//   node tools/difficulty-bots/dead-air.mjs [seeds=20]
import {createRound,tickRound,collectLoot,useHealthKit,healthKitBlock,initEquip,doorSolids} from '../../nodspel/round.js';
import {createCombat,stepCombat} from '../../nodspel/combat.js';
import {createWeapon,fireAimedWeapon,stepWeapon,playerDisplaced} from '../../nodspel/weapon.js';
import {moveWithActors,traceTargets} from '../../nodspel/physics.mjs';
import {RULES,randomFromSeed} from '../../nodspel/levels.js';
import {initDepthRound,stepDepthRaid} from '../../nodspel/depth-raid.js';
import {createDeadAirTrack,stepDeadAir} from '../../nodspel/dead-air.js';
import {DA_EXIT} from '../../nodspel/dead-air-level.js';
import {shieldBlocks} from '../../nodspel/encounters.js';
import {roomAt} from '../../nodspel/perks.js';
import {createDash,startDash,stepDash,dashCharge} from '../../nodspel/dash.js';

// ambush: shoots enemies that have not noticed it yet. avg and weak walk into the fight first, as most players do.
export const DEAD_AIR_TIERS=Object.freeze({
  strong:{aimErrDeg:2,reactMs:200,shotGapMs:450,dodge:.9,dash:true,ambush:true},
  avg:{aimErrDeg:7,reactMs:450,shotGapMs:650,dodge:.6,dash:true,ambush:false},
  weak:{aimErrDeg:14,reactMs:800,shotGapMs:900,dodge:.2,dash:false,ambush:false},
});
const dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z),STEP=.25,DT=1/30,MAX_MS=6*60*1000;
const key=(i,j)=>i*1000+j;

// Breadth-first distance field from one goal over the walkable grid; walking downhill reaches the goal.
function fieldTo(goal,level,solids){
  const R=RULES.playerRadius+.04,seen=new Map(),i0=Math.round(goal.x/STEP),j0=Math.round(goal.z/STEP);
  const ok=(i,j)=>{const x=i*STEP,z=j*STEP;return level.floors.some(f=>Math.abs(x-f.x)<=f.w/2&&Math.abs(z-f.z)<=f.d/2)&&!solids.some(o=>Math.abs(x-o.x)<o.w/2+R&&Math.abs(z-o.z)<o.d/2+R);};
  const queue=[[i0,j0]];seen.set(key(i0,j0),0);
  for(let h=0;h<queue.length;h++){const [i,j]=queue[h],d=seen.get(key(i,j));for(const [a,b] of [[1,0],[-1,0],[0,1],[0,-1]]){const k=key(i+a,j+b);if(seen.has(k)||!ok(i+a,j+b))continue;seen.set(k,d+1);queue.push([i+a,j+b]);}}
  return p=>{const i=Math.round(p.x/STEP),j=Math.round(p.z/STEP);let best=null,bd=Infinity;
    for(let a=-2;a<=2;a++)for(let b=-2;b<=2;b++){const d=seen.get(key(i+a,j+b));if(d!=null&&d<bd){bd=d;best={x:(i+a)*STEP,z:(j+b)*STEP};}}
    return best;};
}
export function runDeadAir({tier,seed}){
  const cfg=DEAD_AIR_TIERS[tier],rng=randomFromSeed(`${seed}:${tier}:bot`),round=createRound(seed,0);
  initDepthRound(round,true,0,{deadAir:true});initEquip(round,{weapon:null,gear:[]});
  const level=round.level,weapon=createWeapon();round.weaponState=weapon;round.kit={medkit:1};
  const combat=createCombat(level,0),track=createDeadAirTrack(),dash=createDash(),solids=[...level.walls,...level.boxes,...doorSolids(level)];
  const tape=level.lootBoxes.find(b=>b.missionItem),gen=level.enemies.find(e=>e.deadAirGenerator);
  const fields=new Map(),toward=(name,goal)=>{if(!fields.has(name))fields.set(name,fieldTo(goal,level,solids));return fields.get(name);};
  let position={...level.start},shotAt=0,seenAt=new Map(),dodge=null,side=1,sideUntil=0,minHealth=round.health,standAt=null,bySource={},now=0;
  for(;now<MAX_MS&&!round.over;now+=DT*1000){
    tickRound(round,now);
    const before={...position},sees=e=>traceTargets(position,e,solids,[])?.kind!=='wall';
    const foes=level.enemies.filter(e=>e.health>0&&e.active!==false&&!e.sleeping&&sees(e)&&!shieldBlocks(e,position,now)&&dist(e,position)<=9&&(cfg.ambush||e.aggro||!e.patrol)).sort((a,b)=>dist(a,position)-dist(b,position));
    for(const e of foes)if(!seenAt.has(e.id))seenAt.set(e.id,now);
    const foe=foes[0];
    if(round.health<45&&(round.kit.medkit>0||round.bag?.medkit>0)&&!healthKitBlock(round))useHealthKit(round,now);
    const stage=gen.health>0?['gen',{x:gen.x,z:gen.z+2}]:!tape.collected?['tape',tape]:['exit',DA_EXIT];
    // A warning aimed at the player: the better the tier, the more often it steps off the line once the aim is set.
    const threat=level.enemies.find(e=>e.health>0&&e.active!==false&&e.windupAt!=null&&e.attackTarget&&dist(e.attackTarget,position)<1.6&&sees(e));
    if(threat&&dodge?.id!==threat.id+threat.windupAt)dodge={id:threat.id+threat.windupAt,go:rng()<cfg.dodge,sign:rng()<.5?1:-1};
    let dir={x:0,z:0};
    const inStand=stage[0]==='exit'&&dist(position,DA_EXIT)<1;
    if(threat&&dodge.go&&threat.windupAt-now<350+100*cfg.dodge){const l=dist(threat,position)||1;dir={x:-(position.z-threat.z)/l*dodge.sign,z:(position.x-threat.x)/l*dodge.sign};
      if(cfg.dash&&dashCharge(dash,now)>=1)startDash(dash,dir,now,round.stats.dashCooldownMs);}
    else if(!foe||dist(foe,position)>weapon.rule.range*.95||foe===gen&&dist(foe,position)>4||inStand){
      const to=toward(...stage)(position);if(to&&!(inStand&&dist(position,DA_EXIT)<.4)){const l=dist(to,position)||1;dir={x:(to.x-position.x)/l,z:(to.z-position.z)/l};}
    }else if(dist(foe,position)<2.2&&foe.speed>0){const l=dist(foe,position)||1;dir={x:(position.x-foe.x)/l,z:(position.z-foe.z)/l};}
    if(now<sideUntil)dir={x:-dir.z*side,z:dir.x*side};
    const speed=round.stats.speed;
    if(dash.remaining===0)position=moveWithActors(position,{x:dir.x*speed*DT,z:dir.z*speed*DT},level.enemies,solids,level.floors,RULES.playerRadius);
    position=stepDash(dash,position,DT,level.enemies,solids,level.floors);
    if((dir.x||dir.z)&&now>=sideUntil&&dist(before,position)<speed*DT*.2){side=-side;sideUntil=now+250;}
    const moving=playerDisplaced(before,position),room=roomAt(level,position);if(room>=0)round.currentRoom=room;
    if(foe&&now>=seenAt.get(foe.id)+cfg.reactMs&&now>=shotAt&&dist(foe,position)<=weapon.rule.range){
      const a=Math.atan2(foe.x-position.x,foe.z-position.z)+(rng()*2-1)*cfg.aimErrDeg*Math.PI/180;
      round.shooter=position;fireAimedWeapon(weapon,round,position,{x:Math.sin(a),z:Math.cos(a)},now,solids,moving,false);round.shooter=null;shotAt=now+cfg.shotGapMs;
    }
    round.shooter=position;stepWeapon(weapon,round,now,DT,solids);round.shooter=null;
    collectLoot(round,position,now,weapon);round.playerMoving=moving;
    const taken=round.telemetry.damageTaken;
    stepCombat(round,combat,position,now,DT,solids,dash);stepDeadAir(round,track,position,now);
    if(round.telemetry.damageTaken>taken){const k=round.lastHit?.source;bySource[k]=(bySource[k]??0)+round.telemetry.damageTaken-taken;}
    if(round.depth.extracting&&standAt==null)standAt=round.telemetry.damageTaken;
    if(!round.over)stepDepthRaid(round,now,position);
    minHealth=Math.min(minHealth,round.health);if(round.hitFeels?.length)round.hitFeels=[];
  }
  return {tier,seed,reason:round.reason??'timeout',seconds:now/1000,damage:round.telemetry.damageTaken,standDamage:standAt==null?null:round.telemetry.damageTaken-standAt,kills:round.enemiesDefeated,minHealth,bySource,killer:round.over&&round.reason==='death'?round.lastHit?.source:null};
}
if(import.meta.url===`file://${process.argv[1]}`){
  const n=Number(process.argv[2]??20);
  for(const tier of Object.keys(DEAD_AIR_TIERS)){
    const runs=Array.from({length:n},(_,i)=>runDeadAir({tier,seed:`da-${i}`})),avg=(k,list=runs)=>(list.reduce((a,r)=>a+(r[k]??0),0)/(list.length||1)).toFixed(0);
    const out=runs.filter(r=>r.reason==='extract'),stand=runs.filter(r=>r.standDamage!=null),killers={},sources={};for(const r of runs)for(const k in r.bySource)sources[k]=Math.round(((sources[k]??0)+r.bySource[k]/n)*10)/10;for(const r of runs)if(r.killer)killers[r.killer]=(killers[r.killer]??0)+1;
    console.log(`${tier}: extracted ${out.length}/${n}, damage ${avg('damage')} (stand ${avg('standDamage',stand)}), lowest health ${avg('minHealth')}, kills ${avg('kills')}, ${avg('seconds')} s, timeouts ${runs.filter(r=>r.reason==='timeout').length}, damage by ${JSON.stringify(sources)}, killers ${JSON.stringify(killers)}`);
  }
}
