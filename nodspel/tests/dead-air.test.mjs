// DEAD AIR vertical slice (docs/dead-air.md): authored layout, the two Hero Rooms, the turret encounter's solutions,
// the recording's extraction/loss rules, no clear bonus, room-identity loot and the observation telemetry.
import test from 'node:test';
import assert from 'node:assert/strict';
import '../../data/items.js';
import '../../data/raid-dead-air.js';
import {RULES} from '../levels.js';
import {infilAreaAt,infilObjective,hasInfilLevel,infilLevelNumbers} from '../infiltrate-level.js';
import {DA_ROOMS,DA_START,DA_EXIT,DA_PROPS,DA_CORRIDORS,DEAD_AIR_LEVEL,DEAD_AIR,DA_COVER} from '../dead-air-level.js';
import {createRound,collectLoot,hitEnemy,doorSolids} from '../round.js';
import {initDepthRound,stepDepthRaid,clearDepthArea,DEPTH} from '../depth-raid.js';
import {shieldBlocks,angleTo} from '../encounters.js';
import '../../data/raid-camera.js';
import {bossCameraLead} from '../boss-camera.js';
import {buildRaidResult} from '../raid-result.js';
import {resolveInfiltrateArea,deadAirRequested} from '../infiltrate-launch.js';
import {createDeadAirTrack,stepDeadAir} from '../dead-air.js';

const R=RULES.playerRadius;
function setup(seed='deadair-test'){const round=createRound(seed,0);initDepthRound(round,true,0,{deadAir:true});return {round,level:round.level};}
function reachSet(level,start){
  const solids=[...level.walls,...level.boxes,...doorSolids(level),...(level.barrels??[]).map(b=>({x:b.x,z:b.z,w:b.r*1.25,d:b.r*1.25}))];
  const onFloor=(x,z)=>[[0,0],[R,R],[-R,R],[R,-R],[-R,-R]].every(([dx,dz])=>level.floors.some(f=>Math.abs(x+dx-f.x)<=f.w/2&&Math.abs(z+dz-f.z)<=f.d/2));
  const free=(x,z)=>onFloor(x,z)&&!solids.some(o=>Math.abs(x-o.x)<o.w/2+R&&Math.abs(z-o.z)<o.d/2+R);
  const step=.25,key=(i,j)=>`${i},${j}`,seen=new Set(),q=[[Math.round(start.x/step),Math.round(start.z/step)]];seen.add(key(...q[0]));
  while(q.length){const [i,j]=q.pop();for(const [di,dj] of [[1,0],[-1,0],[0,1],[0,-1]]){const a=i+di,b=j+dj,k=key(a,b);if(seen.has(k)||!free(a*step,b*step))continue;seen.add(k);q.push([a,b]);}}
  const pts=[...seen].map(k=>k.split(',').map(Number)).map(([i,j])=>({x:i*step,z:j*step}));
  return {within:(p,r)=>pts.some(q=>Math.hypot(q.x-p.x,q.z-p.z)<=r),pts};
}
const walkTo=(round,p,now)=>{collectLoot(round,p,now,null);};

test('DEAD AIR is a registered authored floor and the launch only resolves after the FTUE',()=>{
  assert.ok(hasInfilLevel(DEAD_AIR_LEVEL));
  assert.ok(infilLevelNumbers().every(Number.isInteger),'string-keyed floors never leak into the numbered INFILTRATE picker');
  assert.deepEqual(resolveInfiltrateArea({mode:'deadair',storedArea:'archipelago'}),{area:'bunker',persistArea:false,infiltrate:false,deadAir:true});
  assert.ok(!deadAirRequested({mode:'deadair',ftue:true})&&!deadAirRequested({mode:'deadair',intro:true}));
  assert.equal(resolveInfiltrateArea({mode:'deadair',ftue:true,storedArea:'bunker'}).deadAir,undefined);
});
test('round setup: authored floor, ordinary combat (no stealth, no gadgets, no special kit) and no area clock',()=>{
  const {round,level}=setup();
  assert.ok(level.deadAir&&level.authoredProps&&round.deadAir&&round.infiltrate);
  assert.equal(round.stealth,undefined);assert.equal(round.gadgets,undefined);
  assert.ok(level.enemies.every(e=>!e.infilGuard&&!e.stealth),'enemies use the ordinary combat AI');
  assert.equal(level.hazards.length,0,'no shock pads (cut by the owner, Dec 2026)');
  assert.ok(round.depth.zoneRemainingMs>30*60*1000);
});
test('layout: every room, the recording, all loot and the extract are reachable; the extract is not in the first room or a corridor',()=>{
  const {level}=setup(),reach=reachSet(level,DA_START);
  for(const r of DA_ROOMS)assert.ok(reach.pts.some(p=>p.x>r.x0&&p.x<r.x1&&p.z>r.z0&&p.z<r.z1),`room ${r.id} reachable`);
  for(const b of level.lootBoxes)assert.ok(reach.within(b,RULES.loot.pickupRadius*.9),`loot ${b.item} at ${b.x},${b.z} reachable`);
  assert.ok(reach.within(DA_EXIT,.5),'extract reachable');
  assert.notEqual(infilAreaAt(DA_EXIT),infilAreaAt(DA_START),'extract is not in the start room');
  assert.ok(!DA_CORRIDORS.some(c=>DA_EXIT.x>=c.x0&&DA_EXIT.x<=c.x1&&DA_EXIT.z>=c.z0&&DA_EXIT.z<=c.z1),'extract never in a corridor');
  assert.ok(Math.hypot(DA_EXIT.x-DA_START.x,DA_EXIT.z-DA_START.z)>10);
});
test('hero props sit inside their rooms, never on a doorway lane, the start, the extract or loot',()=>{
  const {level}=setup();
  for(const p of DA_PROPS){
    const room=DA_ROOMS.find(r=>p.x>r.x0&&p.x<r.x1&&p.z>r.z0&&p.z<r.z1);
    assert.ok(room,`${p.hero} at ${p.x},${p.z} is in a room`);
    assert.ok(p.x-p.w/2>=room.x0+.39&&p.x+p.w/2<=room.x1-.39&&p.z-p.d/2>=room.z0+.39&&p.z+p.d/2<=room.z1-.39,`${p.hero} fits inside ${room.id}`);
    for(const c of DA_CORRIDORS)assert.ok(!(Math.abs(p.x-(c.x0+c.x1)/2)<p.w/2+(c.x1-c.x0)/2&&Math.abs(p.z-(c.z0+c.z1)/2)<p.d/2+(c.z1-c.z0)/2+1),`${p.hero} clear of ${c.id}`);
    for(const o of [DA_START,DA_EXIT])assert.ok(Math.hypot(p.x-o.x,p.z-o.z)>2.5);
    for(const b of level.lootBoxes)assert.ok(!(Math.abs(p.x-b.x)<p.w/2&&Math.abs(p.z-b.z)<p.d/2),`${p.hero} does not cover ${b.item}`);
  }
  assert.ok(DA_PROPS.filter(p=>p.hero==='radio_rack').length>=4&&DA_PROPS.some(p=>p.hero==='workbench'),'each Hero Room has its signature props');
});
test('objective: recover the recording (Workshop optional), then extract',()=>{
  const {round,level}=setup();
  let o=infilObjective(round,DA_START);
  assert.equal(o.id,'tape');assert.equal(o.optional.short,'WORKSHOP');
  round.deadAirVisited.workshop=true;assert.equal(infilObjective(round,DA_START).optional,null,'optional hint goes once the workshop is seen');
  const tape=level.lootBoxes.find(b=>b.missionItem);
  walkTo(round,tape,10);
  assert.deepEqual(round.missionItems,[DEAD_AIR.missionItem]);
  assert.equal(Object.values(round.bag).reduce((a,b)=>a+b,0),0,'the recording never takes a bag slot');
  o=infilObjective(round,tape);assert.equal(o.id,'extract');assert.deepEqual(o.point,DA_EXIT);
});
test('boss presence (docs/GAME-notes.md): the turret reads bigger than the operator and its hit radius follows the model',()=>{
  const {level}=setup(),turret=level.enemies.find(e=>e.deadAirTurret),others=level.enemies.filter(e=>!e.deadAirTurret&&!e.deadAirGenerator);
  assert.ok(turret.visualScale>=1.5&&turret.menace===true,'only the DEAD AIR turret is scaled up and gets the coral eye');
  assert.ok(Math.abs(turret.r-.48*turret.visualScale)<.06,'hit radius scales with the model');
  assert.ok(others.every(e=>e.visualScale==null&&!e.menace),'patrols and sleepers keep their normal size');
});
test('boss camera lead: within range the camera leans toward the turret (capped); not out of range, not after it dies',()=>{
  const {level}=setup(),turret=level.enemies.find(e=>e.deadAirTurret),rule=globalThis.DATA.raidCamera.bossLead,out={x:0,z:0,boss:null};
  const door={x:20,z:.5};
  bossCameraLead(door,level.enemies,rule,out);
  assert.equal(out.boss,turret);assert.ok(out.x>0,'leans east toward the turret');
  assert.ok(Math.hypot(out.x,out.z)<=rule.maxShift+1e-9,'capped');
  bossCameraLead({x:-9,z:1.5},level.enemies,rule,out);assert.equal(out.boss,null,'out of range: no lead');
  turret.health=0;bossCameraLead(door,level.enemies,rule,out);assert.equal(out.boss,null,'dead turret: no lead');
  assert.ok(globalThis.DATA.raidDeadAir.turret.health>3,'the boss takes more than one flank window');
});
test('encounter: the Workshop generator feeds the turret shield; breaking it drops the shield for good',()=>{
  const {round,level}=setup();
  const turret=level.enemies.find(e=>e.deadAirTurret),gen=level.enemies.find(e=>e.deadAirGenerator);
  const front={x:turret.x+Math.sin(turret.facing)*3,z:turret.z+Math.cos(turret.facing)*3};
  assert.ok(shieldBlocks(turret,front,5),'front shots are blocked while powered');
  hitEnemy(round,gen.id,10,gen.health,null);
  assert.equal(gen.health,0);assert.ok(round.powerCut);
  assert.ok(!shieldBlocks(turret,front,20)&&!shieldBlocks(turret,front,1e9),'shield stays down');
});
test('encounter: the turret has a reachable flank, and the fuel drums sit on both patrol lanes',()=>{
  const {level}=setup(),reach=reachSet(level,DA_START);
  const turret=level.enemies.find(e=>e.deadAirTurret),arc=turret.frontShield*Math.PI/180;
  const flank=reach.pts.filter(p=>{const d=Math.hypot(p.x-turret.x,p.z-turret.z);if(d<1.2||d>RULES.weapon.range)return false;
    let a=angleTo(turret,p)-turret.facing;a=Math.atan2(Math.sin(a),Math.cos(a));return Math.abs(a)>arc+.1;});
  assert.ok(flank.length>10,'walkable spots outside the shield arc within weapon range');
  const patrols=level.enemies.filter(e=>e.encounter==='patrol'&&e.deadAirRoom==='relay');assert.equal(patrols.length,2);
  for(const p of patrols)assert.ok(p.patrol.points.some(pt=>level.barrels.some(d=>Math.hypot(d.x-pt.x,d.z-pt.z)<=d.blastRadius)),`${p.id} walks into a drum's blast`);
});
test('DEAD AIR 2: Barracks and Ammo Storage are optional dead ends with their own loot and a keeper in storage',()=>{
  const {level}=setup();
  for(const id of ['barracks','ammo']){
    const r=DA_ROOMS.find(x=>x.id===id);assert.ok(r&&!r.hero,`${id} exists and is not a Hero Room`);
    assert.equal(Object.values(r.open).flat().length,1,`${id} has one doorway: never on the way`);
    assert.ok(level.lootBoxes.some(b=>b.lootRoom===id),`${id} has room loot`);
  }
  const keeper=level.enemies.find(e=>e.id==='deadair-keeper'),ammo=DA_ROOMS.find(r=>r.id==='ammo');
  assert.ok(keeper.patrol.points.every(p=>p.x>ammo.x0&&p.x<ammo.x1&&p.z>ammo.z0&&p.z<ammo.z1),'the keeper paces inside the storage');
});
test('DEAD AIR 2 high-risk salvage: taking the recording wakes the barracks and releases the strongboxes',()=>{
  const {round,level}=setup(),track=createDeadAirTrack();
  const sleepers=level.enemies.filter(e=>e.deadAirRoom==='barracks');
  assert.equal(sleepers.length,DEAD_AIR.barracks.sleepers);
  assert.ok(sleepers.every(e=>e.sleeping&&e.active!==false),'dormant through the area wake, but present');
  assert.ok(!level.lootBoxes.some(b=>b.lootRoom==='strongbox'),'no strongbox before the recording');
  const barracks=DA_ROOMS.find(r=>r.id==='barracks');
  for(const e of sleepers)assert.ok(e.patrol.points.every(p=>p.x>barracks.x0&&p.x<barracks.x1&&p.z>barracks.z0&&p.z<barracks.z1),'they pace inside the barracks');
  assert.equal(stepDeadAir(round,track,{x:-10,z:0},10).some(e=>e.type==='barracks-wake'),false);
  round.missionItems=[DEAD_AIR.missionItem];level.lootBoxes.find(b=>b.missionItem).collected=true;
  const ev=stepDeadAir(round,track,{x:30,z:-17},20);
  assert.ok(ev.some(e=>e.type==='barracks-wake'&&e.reason==='tape'));
  assert.ok(ev.some(e=>e.type==='strongbox-released'&&e.count===DEAD_AIR.barracks.strongboxes));
  assert.ok(sleepers.every(e=>!e.sleeping));
  const boxes=level.lootBoxes.filter(b=>b.lootRoom==='strongbox');
  assert.equal(boxes.length,DEAD_AIR.barracks.strongboxes);
  for(const b of boxes){assert.ok(DEAD_AIR.lootPools.strongbox[b.item]);assert.ok(RULES.loot.types.includes(b.item));assert.ok(b.x>barracks.x0&&b.x<barracks.x1&&b.z>barracks.z0&&b.z<barracks.z1);}
  assert.equal(stepDeadAir(round,track,{x:30,z:-17},30).filter(e=>e.type==='strongbox-released'||e.type==='barracks-wake').length,0,'once per raid');
  const obj=infilObjective(round,{x:30,z:-17});
  assert.equal(obj.id,'extract');assert.match(obj.optional?.text??'',/STRONGBOX/);
  const reach=reachSet(level,DA_START);for(const b of boxes)assert.ok(reach.within(b,RULES.loot.pickupRadius*.9),'strongbox reachable');
});
test('DEAD AIR 2: shooting a sleeper wakes the barracks early, but the strongboxes still wait for the recording',()=>{
  const {round,level}=setup(),track=createDeadAirTrack();
  const s=level.enemies.find(e=>e.deadAirRoom==='barracks');s.health-=1;
  const ev=stepDeadAir(round,track,{x:-8,z:11},10);
  assert.ok(ev.some(e=>e.type==='barracks-wake'&&e.reason==='hit'));
  assert.ok(level.enemies.filter(e=>e.deadAirRoom==='barracks').every(e=>!e.sleeping));
  assert.ok(!level.lootBoxes.some(b=>b.lootRoom==='strongbox'));
});
test('no room-clear objective: killing everything pays nothing and opens nothing',()=>{
  const {round,level}=setup();
  for(const e of level.enemies)e.health=0;
  assert.equal(clearDepthArea(round,5),false);
  assert.ok(!level.lootBoxes.some(b=>b.clearCache));assert.equal(round.levelsCleared,0);
});
test('extraction brings the recording home; death reports it lost; the protected-slot rules never see it',()=>{
  const ext=setup('da-ext'),tape=ext.level.lootBoxes.find(b=>b.missionItem);
  walkTo(ext.round,tape,10);
  for(let t=20;t<=240+DEAD_AIR.finalStand.holdMs+DEAD_AIR.finalStand.finaleMs&&!ext.round.over;t+=100)stepDepthRaid(ext.round,t,DA_EXIT); // the final stand
  assert.equal(ext.round.reason,'extract');assert.equal(ext.round.depth.earlyExtract,false,'no "early extraction" copy on DEAD AIR');
  let r=buildRaidResult(ext.round,{endedAt:1});
  assert.deepEqual(r.missionItems,[DEAD_AIR.missionItem]);assert.equal(r.mission.recovered,true);assert.ok(!r.extracted.includes(DEAD_AIR.missionItem));
  const die=setup('da-die');walkTo(die.round,die.level.lootBoxes.find(b=>b.missionItem),10);
  die.round.over=true;die.round.reason='death';
  r=buildRaidResult(die.round,{endedAt:1});
  assert.deepEqual(r.missionItems,[]);assert.deepEqual(r.missionLost,[DEAD_AIR.missionItem]);assert.equal(r.mission.recovered,false);
  const item=globalThis.DATA.items.find(i=>i.id===DEAD_AIR.missionItem);
  assert.ok(item&&item.missionKey&&item.sellValue===0&&item.stackSize===1,'mission key: no sale value, one unit');
});
test('room identity steers loot probabilities from data, seeded, never a fixed material',()=>{
  const pools=DEAD_AIR.lootPools,seen={};
  for(let s=0;s<40;s++){const {level}=setup('seed-'+s);for(const b of level.lootBoxes.filter(b=>b.lootRoom&&!b.missionItem)){
    assert.ok(pools[b.lootRoom][b.item],`${b.item} belongs to the ${b.lootRoom} pool`);assert.ok(RULES.loot.types.includes(b.item));
    (seen[b.lootRoom]??=new Set()).add(b.item);}}
  assert.ok(seen.workshop.size>=3&&seen.radio.size>=3,'several outcomes per room: no guaranteed material');
  const a=setup('same').level.lootBoxes.map(b=>b.item),b=setup('same').level.lootBoxes.map(b=>b.item);
  assert.deepEqual(a,b,'deterministic per seed');
});
test('telemetry: hero-room visits, clue once, recording seen and taken, power cut, pickups by room',()=>{
  const {round,level}=setup(),track=createDeadAirTrack(),ev=[];
  const step=(p,t)=>ev.push(...stepDeadAir(round,track,p,t));
  step(DA_START,0);step({x:7.5,z:-15},1000);step({x:10,z:-18},1500);
  const clue=level.mission.clues.find(c=>c.room==='workshop');step(clue,2000);step(clue,2500);
  assert.equal(ev.filter(e=>e.type==='clue').length,1);
  hitEnemy(round,level.enemies.find(e=>e.deadAirGenerator).id,3000,9,null);step(clue,3000);
  const tape=level.lootBoxes.find(b=>b.missionItem);step({x:tape.x,z:tape.z+3},4000);
  walkTo(round,tape,4100);step(tape,4100);
  const crate=level.lootBoxes.find(b=>b.lootRoom==='radio'&&!b.missionItem);walkTo(round,crate,4200);step(crate,4200);
  const types=ev.map(e=>e.type);
  for(const t of ['room-enter','room-exit','clue','generator-seen','power-cut','tape-seen','tape-taken','pickup'])assert.ok(types.includes(t),t);
  assert.ok(ev.some(e=>e.type==='room-exit'&&e.room==='workshop'&&e.hero&&e.ms>0),'hero-room visit duration');
  assert.equal(ev.find(e=>e.type==='pickup').room,'radio');
});

// Less loot, worth more (Graff playtest, 19 Dec 2026): one guarded cache per threatened room, none in the approach.
test('loot: one marked cache per room that has a threat, from data; none in the approach',()=>{
  for(const seed of ['l1','l2','l3']){
    const {level}=setup(seed),crates=level.lootBoxes.filter(b=>b.lootRoom&&!b.missionItem);
    const total=Object.values(DEAD_AIR.crates).reduce((a,n)=>a+n,0);
    assert.equal(crates.length,total);
    for(const [room,n] of Object.entries(DEAD_AIR.crates))assert.equal(crates.filter(b=>b.lootRoom===room).length,n,room);
    assert.ok(crates.every(b=>b.marked&&b.source.startsWith('CACHE · ')));
    assert.ok(total<=6,'no more than six room caches');
  }
});

import {createCombat,stepCombat} from '../combat.js';
test('boss phase 2: at half health the turret overloads, fires longer salvos and lobs a shell that spares itself',()=>{
  const {round,level}=setup('boss');
  const turret=level.enemies.find(e=>e.deadAirTurret);
  for(const e of level.enemies)if(e!==turret)e.health=0;
  assert.equal(turret.maxHealth,DEAD_AIR.turret.health);
  const combat=createCombat(level,0),player={x:turret.x-6,z:turret.z};
  turret.facing=angleTo(turret,player);
  let t=0;const run=ms=>{for(const end=t+ms;t<end;t+=50)stepCombat(round,combat,player,t,.05,level.walls);};
  run(6000);
  assert.ok(!turret.overloaded,'full health: no overload');
  assert.equal(combat.blasts.length,0,'no shells before the overload');
  turret.health=Math.floor(DEAD_AIR.turret.health*DEAD_AIR.turret.overload.atFraction);
  const shots=combat.nextId;let lobbed=false;
  for(const end=t+6000;t<end&&!lobbed;t+=50){stepCombat(round,combat,player,t,.05,level.walls);lobbed=combat.blasts.some(b=>b.sparesSource&&b.enemyId===turret.id);}
  assert.ok(turret.overloaded,'overloaded at the threshold');
  assert.ok(lobbed,'a shell was lobbed at the player');
  assert.ok(combat.blasts.every(b=>Math.hypot(b.x-player.x,b.z-player.z)<.01),'on the player\'s spot');
  // a shell landing on the turret itself never hurts it
  const before=turret.health;
  combat.blasts.length=0;combat.blasts.push({id:999,x:turret.x,z:turret.z,radius:2,at:t,detonateAt:t+1,source:'shield_turret',enemyId:turret.id,sparesSource:true});
  player.x=turret.x-12;run(200);
  assert.equal(turret.health,before);
  assert.ok(combat.nextId>shots);
});
test('boss telemetry and reward: overload once, the wreck cache drops on the kill and is reachable',()=>{
  const {round,level}=setup('boss-drop'),track=createDeadAirTrack(),ev=[];
  const turret=level.enemies.find(e=>e.deadAirTurret);
  const drop=level.deadAirTurretDrop;
  assert.ok(drop&&DEAD_AIR.lootPools.strongbox[drop.item]&&RULES.loot.types.includes(drop.item));
  assert.ok(!level.lootBoxes.includes(drop),'not on the floor before the kill');
  assert.ok(reachSet(level,DA_START).within(drop,RULES.loot.pickupRadius*.9),'wreck cache reachable');
  turret.overloaded=true;ev.push(...stepDeadAir(round,track,DA_START,10),...stepDeadAir(round,track,DA_START,20));
  assert.equal(ev.filter(e=>e.type==='turret-overload').length,1);
  turret.health=0;ev.push(...stepDeadAir(round,track,DA_START,30),...stepDeadAir(round,track,DA_START,40));
  assert.equal(ev.filter(e=>e.type==='turret-drop').length,1);
  assert.ok(level.lootBoxes.includes(drop));
});

// Tempo (Robert 20 Dec 2026): one grunt walks the hall so the first fight lands within seconds of control.
test('tempo: a hall patrol, from data, walks the hall clear of cover and is reachable from the start',()=>{
  const {level}=setup('hall'),hall=level.enemies.filter(e=>e.deadAirRoom==='hall');
  assert.equal(hall.length,DEAD_AIR.hallPatrol.count);
  const room=DA_ROOMS.find(r=>r.id==='hall');
  for(const e of hall)for(const p of e.patrol.points){
    assert.ok(p.x>room.x0+.5&&p.x<room.x1-.5&&p.z>room.z0+.5&&p.z<room.z1-.5,'inside the hall');
    assert.ok(DA_COVER.every(c=>Math.abs(c.x-p.x)>c.w/2+.6||Math.abs(c.z-p.z)>c.d/2+.6),'clear of cover');
    assert.ok(reachSet(level,DA_START).within(p,1),'reachable');
  }
});

// Final stand (Graff / Robert 20 Dec 2026; v2 21 Dec: fast rushers from a warmed pool, flare finale).
test('final stand: holding the beam wakes rusher waves at their thresholds; stepping out drains, never resets; full hold flares, then extracts',()=>{
  const {round,level}=setup('stand'),F=DEAD_AIR.finalStand,tape=level.lootBoxes.find(b=>b.missionItem);
  const pool=level.enemies.filter(e=>e.deadAirStand),total=F.waves.reduce((a,w)=>a+w.count,0);
  assert.equal(pool.length,total,'the whole stand is built with the level (shaders warm with it)');
  assert.ok(pool.every(e=>e.type==='rusher'&&e.swarm&&e.active===false&&!e.aggro),'pool sleeps as rushers until called');
  assert.ok(pool.every(e=>e.speed>=3),'stand rushers are fast, not grunt pace (patrol grunts walk 1 m/s)');
  walkTo(round,tape,10);
  const away={x:DA_EXIT.x,z:DA_EXIT.z-4},events=[],awake=()=>pool.filter(e=>e.active!==false).length;
  let t=20;const step=(ms,p)=>{for(const end=t+ms;t<end&&!round.over;t+=100){const r=stepDepthRaid(round,t,p);if(r)events.push(r);}};
  step(400,DA_EXIT);
  assert.equal(events[0],'stand-started');
  assert.equal(awake(),F.waves[0].count,'first wave arrives with the call to hold');
  assert.ok(pool.filter(e=>e.active!==false).every(e=>e.aggro&&e.health===F.health));
  for(const e of pool.filter(e=>e.active!==false))assert.ok(reachSet(level,DA_START).within(e,1.2),'stand spawns are reachable');
  step(F.holdMs*.2,DA_EXIT);const held=round.depth.extracting.progress;
  assert.equal(round.depth.extracting.inside,true);
  step(2000,away);
  assert.equal(round.depth.extracting.inside,false,'HUD knows you stepped out');
  assert.ok(round.depth.extracting&&round.depth.extracting.progress<held&&round.depth.extracting.progress>0,'stepping out drains, does not reset');
  pool.find(e=>e.active!==false).health=0;
  step(F.holdMs*1.2,DA_EXIT);
  assert.ok(events.includes('stand-finale'),'the beam flares before extracting');
  assert.equal(round.reason,'extract');
  assert.ok(events.indexOf('zone-extracted')>events.indexOf('stand-finale'));
  assert.equal(awake(),total,'every wave came, once');
  assert.ok(pool.every(e=>e.health<=0),'the flare drops every rusher still standing');
  assert.ok(events.filter(e=>e==='stand-wave').length===F.waves.length-1);
});
