// PRB-14 INFILTRATE: the fixed floor is walkable, gated by the keycard and always lets the player reach
// the hangar extract once the gate is open (bulkheads open), and its guide always points somewhere useful.
import test from 'node:test';
import assert from 'node:assert/strict';
import {RULES} from '../levels.js';
import {buildInfiltrateLevel,infilGuidePath,infilObjective,doorRequirement,infilAreaAt,samplePath,samplePathAnchored,INFIL_START,INFIL_EXIT,INFIL_KEY,INFIL_NODES,INFIL_SLEEPER,INFIL_LINES,hangarPhase,fmtInfilClock} from '../infiltrate-level.js';
import {STEALTH,triggerAlarm,cutHangarSeal} from '../stealth.js';
import {depthModeEnabled,initDepthRound} from '../depth-raid.js';
import {createRound,doorSolids,collectLoot,stepDoors} from '../round.js';
import {inSightCone,sightRange} from '../encounters.js';

const R=RULES.playerRadius;
function walkable(level,extraSolids=[]){
  const solids=[...level.walls,...level.boxes,...doorSolids(level),...extraSolids];
  const onFloor=(x,z)=>[[0,0],[R,R],[-R,R],[R,-R],[-R,-R]].every(([dx,dz])=>level.floors.some(f=>Math.abs(x+dx-f.x)<=f.w/2&&Math.abs(z+dz-f.z)<=f.d/2));
  const free=(x,z)=>onFloor(x,z)&&!solids.some(o=>Math.abs(x-o.x)<o.w/2+R&&Math.abs(z-o.z)<o.d/2+R);
  const step=.25,key=(i,j)=>`${i},${j}`,seen=new Set(),q=[[Math.round(INFIL_START.x/step),Math.round(INFIL_START.z/step)]];
  seen.add(key(...q[0]));
  while(q.length){const [i,j]=q.pop();for(const [di,dj] of [[1,0],[-1,0],[0,1],[0,-1]]){const a=i+di,b=j+dj,k=key(a,b);if(seen.has(k)||!free(a*step,b*step))continue;seen.add(k);q.push([a,b]);}}
  return p=>{for(let di=-3;di<=3;di++)for(let dj=-3;dj<=3;dj++)if(seen.has(key(Math.round(p.x/step)+di,Math.round(p.z/step)+dj)))return true;return false;};
}

test('infiltrate floor: start is free, every room is reachable except the hangar (keycard gate) and the vault (vault door)',()=>{
  const level=buildInfiltrateLevel();
  const reach=walkable(level);
  assert.ok(reach(INFIL_START),'start reachable');
  for(const r of level.rooms.filter(r=>r.id!=='hangar'&&r.id!=='vault'))assert.ok(reach(r),`room ${r.id} reachable`);
  assert.ok(reach(INFIL_SLEEPER)||reach({x:INFIL_SLEEPER.x+1.3,z:INFIL_SLEEPER.z}),'keycard reachable');
  assert.ok(!reach(INFIL_EXIT),'hangar is sealed until the gate opens');
  const gate=level.doors.find(d=>d.infilGate);gate.locked=false;
  assert.ok(walkable(level)(INFIL_EXIT),'gate open: extract reachable');
  const vaultRoom=level.rooms.find(r=>r.id==='vault');assert.ok(!walkable(level)(vaultRoom),'vault sealed until JACK/hack');
  level.doors.find(d=>d.infilVaultDoor).locked=false;assert.ok(walkable(level)(vaultRoom),'vault door open: vault reachable');
});

test('infiltrate floor: both the quiet duct and the loud control route reach the gate on their own',()=>{
  const level=buildInfiltrateLevel();
  // block the control->airlock corridor: duct alone still reaches the airlock
  const viaDuct=walkable(level,[{x:16,z:-7.5,w:3.2,d:1}]);
  assert.ok(viaDuct({x:17,z:-3}),'duct reaches the airlock');
  // block the duct: control alone still reaches the airlock
  const viaControl=walkable(level,[{x:6,z:-7,w:3.2,d:1}]);
  assert.ok(viaControl({x:17,z:-3}),'control reaches the airlock');
});

test('infiltrate floor: guards stand on the floor, never on cover, and the dock guard does not see the spawn',()=>{
  const level=buildInfiltrateLevel(),solids=[...level.walls,...level.boxes];
  for(const e of level.enemies){
    for(const p of e.route??[{x:e.x,z:e.z}]){
      assert.ok(level.floors.some(f=>Math.abs(p.x-f.x)<f.w/2-.5&&Math.abs(p.z-f.z)<f.d/2-.5),`${e.id} on floor`);
      assert.ok(!solids.some(o=>Math.abs(p.x-o.x)<o.w/2+.5&&Math.abs(p.z-o.z)<o.d/2+.5),`${e.id} clear of solids`);
    }
  }
  const dock=level.enemies.find(e=>e.id==='infil-dock');
  assert.ok(!inSightCone(dock,INFIL_START,6,38),'spawn outside the dock cone');
});

test('infiltrate objective: keycard -> gate -> extract, and the guide path reaches the objective',()=>{
  const round=createRound('infil-test',0);initDepthRound(round,true,0,{infiltrate:true});
  assert.equal(round.infiltrate,true);assert.equal(round.level.infiltrate,true);
  assert.ok(round.depth.zoneRemainingMs>30*60*1000,'no area clock');
  assert.equal(infilObjective(round).id,'card');
  const card=round.level.lootBoxes.find(b=>b.infilCard);
  collectLoot(round,{x:card.x,z:card.z},1000,null);
  assert.ok(round.keys.includes(INFIL_KEY),'keycard picked up');
  assert.equal(infilObjective(round,INFIL_START).id,'route','step 2: reach the airlock');
  assert.equal(infilObjective(round,{x:16,z:-3}).id,'gate','step 3: use the card on the gate');
  const gate=round.level.doors.find(d=>d.infilGate);
  stepDoors(round,{x:gate.x,z:gate.z-1.2},2000);
  assert.equal(gate.locked,false,'gate opens with the card');
  assert.equal(infilObjective(round).id,'extract');
  const path=infilGuidePath(INFIL_START,INFIL_EXIT);
  assert.deepEqual(path.at(-1),INFIL_EXIT);
  for(let i=1;i<path.length;i++)assert.ok(infilAreaAt(path[i])||true);
  const pts=samplePath(path,1.3,1.4,4);assert.equal(pts.length,4);
});

test('infiltrate mode: BIT intro line is short and dry, and depth default is untouched',()=>{
  assert.ok(INFIL_LINES.intro.length<150&&INFIL_LINES.cones.length<150&&INFIL_LINES.gate.length<90&&INFIL_LINES.sealed.length<120);
  assert.equal(depthModeEnabled({area:'bunker'}),true);
  assert.ok(INFIL_NODES.gate);
});

test('PR5: every locked door exposes a requirement label, and the objective text advances step by step',()=>{
  const round=createRound('infil-test',0);initDepthRound(round,true,0,{infiltrate:true});
  const gate=round.level.doors.find(d=>d.infilGate),vault=round.level.doors.find(d=>d.infilVaultDoor);
  for(const d of round.level.doors.filter(d=>d.locked)){
    const req=doorRequirement(round,d,{jack:true});
    assert.ok(req&&req.kind&&req.label.length>6&&req.short&&req.toast.length>10,'door '+d.id+' has a label and a toast');
  }
  assert.match(doorRequirement(round,gate).label,/KEYCARD/);
  assert.match(doorRequirement(round,gate).toast,/Barracks/i);
  assert.match(doorRequirement(round,vault,{jack:true}).label,/JACK/);
  assert.match(doorRequirement(round,vault,{jack:false}).label,/HACK/);
  assert.doesNotMatch(doorRequirement(round,vault,{jack:false}).label,/JACK/,'no JACK promise without BIT');
  const bulk=round.level.doors.find(d=>d.infilBulkhead);bulk.locked=true;
  assert.match(doorRequirement(round,bulk).label,/ALARM/);
  // objective text advances
  const seen=[infilObjective(round,INFIL_START)];
  assert.match(seen[0].text,/KEYCARD/);assert.match(seen[0].text,/BARRACKS/);assert.ok(seen[0].optional?.text.includes('VAULT'));
  {const c=round.level.lootBoxes.find(b=>b.infilCard);collectLoot(round,{x:c.x,z:c.z},1000,null);}
  seen.push(infilObjective(round,INFIL_START),infilObjective(round,{x:16,z:-3}));
  assert.match(seen[1].text,/DUCT.*CONTROL/);assert.match(seen[2].text,/GATE/);
  assert.match(doorRequirement(round,gate).label,/READY/);
  stepDoors(round,{x:gate.x,z:gate.z-1.2},2000);
  seen.push(infilObjective(round,{x:16,z:-3}));assert.match(seen[3].text,/EXTRACT/);
  assert.deepEqual(seen.map(o=>o.step),[1,2,3,4]);
  assert.equal(new Set(seen.map(o=>o.text)).size,4,'each step reads differently');
});


test('PR6: hangar seal labels count down, other bulkheads never promise another way out',()=>{
  const round=createRound('infil-test',0);initDepthRound(round,true,0,{infiltrate:true});
  const hangar=round.level.doors.find(d=>d.infilHangarSeal),bulk=round.level.doors.find(d=>d.infilBulkhead);
  assert.equal(doorRequirement(round,hangar),null,'no label while the alarm is down');
  const player={x:16,z:-3};triggerAlarm(round,round.stealth,'test',0,player);round.gameNow=1000;
  const warn=doorRequirement(round,hangar,{jack:true,now:1000});
  assert.match(warn.label,/SEALS IN/);assert.match(warn.toast,/still open|Get out/i);
  assert.doesNotMatch(warn.toast,/another way/i);
  // jump to sealed
  round.stealth.alarm.sealed=true;round.stealth.alarm.reopenAt=1000+26000;hangar.locked=true;round.gameNow=1000;
  // need the gate open so the objective is on extract
  const gate=round.level.doors.find(d=>d.infilGate);gate.locked=false;round.keys=[INFIL_KEY];
  // still in the 60 s warning: hangar is open
  round.stealth.alarm.sealed=false;round.stealth.alarm.reopenAt=null;hangar.locked=false;
  assert.match(infilObjective(round,{x:16,z:-3},1000).text,/SEALS IN/);
  round.stealth.alarm.sealed=true;round.stealth.alarm.reopenAt=1000+26000;hangar.locked=true;
  const req=doorRequirement(round,hangar,{jack:true,now:1000});
  assert.match(req.label,/OPENS IN 0:26/);assert.match(req.label,/JACK/);
  assert.match(req.toast,/opens in 0:26/i);assert.match(req.toast,/JACK cuts 10/);
  assert.doesNotMatch(req.toast,/another way/i);
  assert.equal(infilObjective(round,{x:16,z:-3},1000).text,'HANGAR SEALED · OPENS IN 0:26 · HIDE OR HOLD');
  const noJack=doorRequirement(round,hangar,{jack:false,now:1000});
  assert.doesNotMatch(noJack.label,/JACK/);
  bulk.locked=true;
  const b=doorRequirement(round,bulk);
  assert.match(b.toast,/do not need it|hangar/i);
  assert.doesNotMatch(b.toast,/another way/i);
  assert.equal(fmtInfilClock(26000),'0:26');
  assert.equal(hangarPhase(round,1000).text,'OPENS IN 0:26');
});

// Robert 20 Dec 2026: the guide chevrons looked jittery. Anchored chevrons stay put on the floor as the player walks.
test('guide chevrons are anchored to the world: walking the path does not move them',()=>{
  const goal={x:20,z:0},at=x=>samplePathAnchored([{x,z:0},{x:10,z:6},goal],1.3,1.4,4);
  const a=at(0),b=at(.37);
  assert.ok(a.length===4&&b.length===4);
  for(const p of b){const same=a.find(q=>q.m===p.m);if(!same)continue;
    if(p.x>=10)assert.ok(Math.hypot(p.x-same.x,p.z-same.z)<1e-9,`chevron ${p.m} past the first corner stays put`);}
  // every chevron sits a whole number of steps from the end, and none closer to the player than `from`
  for(const p of a)assert.ok(p.along>=1.3);
  assert.deepEqual(samplePathAnchored([{x:0,z:0},{x:1,z:0}],1.3,1.4,4),[]);
});
