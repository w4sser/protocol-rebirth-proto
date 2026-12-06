// PRB-14 PR7 INFILTRATE toolkit: one-tap pistol/MP swap, scarce ammo, knife + JACK when dry, smoke, and the
// hunt wave that always answers loot taken from a protected room (the vault).
import test from 'node:test';
import assert from 'node:assert/strict';
import {createRound,hitEnemy} from '../round.js';
import {initDepthRound} from '../depth-raid.js';
import {stepStealth,guardSees,queueAlert,stealthObstacles,STEALTH,huntSpawnPoint} from '../stealth.js';
import {stepGadgets,cameraSees,cameraFacing,GADGETS} from '../infiltrate-gadgets.js';
import {initTool,throwTool,stepTools,smokeBlocks,inSmoke,toolDef,INFIL_SMOKE} from '../tools.js';
import {fireWeapon} from '../weapon.js';
import {createInfilKit,activeWeapon,swapWeapon,autoSwapIfDry,kitDry,ammoLeft,shotAlertRadius,knifeStrike,knifeTarget,infilSmokeLaunch,INFIL_KIT} from '../infiltrate-kit.js';
import {RULES} from '../levels.js';
import {INFIL_PROTECTED} from '../infiltrate-level.js';

function setup(seed='kit'){const round=createRound(seed,0);initDepthRound(round,true,0,{infiltrate:true});return {round,st:round.stealth,g:round.gadgets,level:round.level};}
// one stand-alone patrol guard facing +z at (0,0), everyone else parked far away and asleep
function lone(round){
  const [e,...rest]=round.level.enemies.filter(x=>x.stealth);
  for(const o of rest){o.x=80+Math.random();o.z=80;o.stealth.state='asleep';}
  e.x=0;e.z=0;e.facing=0;e.route=[{x:0,z:0}];e.stealth.state='patrol';e.stealth.sus=0;e.postFacing=0;e.infilHeavy=false;e.frontShield=0;
  round.level.walls=[];round.level.boxes=[];round.level.doors=[];
  return e;
}
const run=(round,st,p,from,ms,input={})=>{let t=from;for(;t<from+ms;t+=50){round.gameNow=t;stepStealth(round,st,p,t,.05,input);}return t;};

test('kit: pistol first, one tap swaps to the MP and back; ammo is a fixed, scarce budget with no free reserve',()=>{
  const kit=createInfilKit();
  assert.equal(kit.active,'pistol');
  assert.equal(ammoLeft(kit.weapons.pistol),INFIL_KIT.pistol.total);assert.equal(ammoLeft(kit.weapons.mp),INFIL_KIT.mp.total);
  assert.ok(Number.isFinite(kit.weapons.pistol.reserve)&&Number.isFinite(kit.weapons.mp.reserve),'never the infinite default reserve');
  assert.ok(INFIL_KIT.pistol.total+INFIL_KIT.mp.total<=40,'scarce: a few dozen rounds for the whole run');
  assert.ok(INFIL_KIT.pistol.stats.shotIntervalMs>INFIL_KIT.mp.stats.shotIntervalMs*2,'pistol is slow, MP is fast');
  assert.ok(swapWeapon(kit));assert.equal(kit.active,'mp');assert.equal(activeWeapon(kit),kit.weapons.mp);
  assert.ok(swapWeapon(kit));assert.equal(kit.active,'pistol');
  // empty the MP: a tap no longer strands you on it
  kit.weapons.mp.ammo=0;kit.weapons.mp.reserve=0;assert.equal(swapWeapon(kit),false);assert.equal(kit.active,'pistol');
  // pistol runs dry -> auto hop to MP only if MP has rounds; both dry -> kitDry (knife + JACK)
  kit.weapons.mp.ammo=3;kit.weapons.pistol.ammo=0;kit.weapons.pistol.reserve=0;
  assert.ok(autoSwapIfDry(kit));assert.equal(kit.active,'mp');assert.equal(kitDry(kit),false);
  kit.weapons.mp.ammo=0;assert.ok(kitDry(kit));
});
test('kit: magazines empty for real -- the pistol fires 12 shots in total, then nothing',()=>{
  const kit=createInfilKit(),w=kit.weapons.pistol;let shots=0,t=0;
  for(;t<60000;t+=100){if(fireWeapon(w,{x:0,z:0},{x:0,z:1},t,null))shots++;}
  assert.equal(shots,INFIL_KIT.pistol.total);assert.equal(ammoLeft(w),0);
});
test('silenced pistol carries ~1.4 m through walls, the MP ~9 m: a guard round the corner hears only the MP',()=>{
  const kit=createInfilKit();
  assert.ok(shotAlertRadius(kit)<STEALTH.shotNearR,'pistol quieter than an unsilenced shot');
  swapWeapon(kit);assert.ok(shotAlertRadius(kit)>=8,'MP is loud');
  for(const gun of ['pistol','mp']){
    const {round,st}=setup('kit-noise-'+gun),e=lone(round);e.facing=0; // looks +z
    const p={x:0,z:-5};const k=createInfilKit();if(gun==='mp')swapWeapon(k);
    queueAlert(st,p,0,'shot',shotAlertRadius(k));run(round,st,p,0,100);
    assert.equal(e.stealth.state==='alert',gun==='mp',`${gun}: guard 5 m behind the shooter ${gun==='mp'?'hears':'does not hear'} it`);
  }
});
test('knife: when both guns are dry, a close guard is knifed (lethal from behind); nothing in reach = no strike',()=>{
  const {round}=setup('kit-knife'),e=lone(round),kit=createInfilKit();
  assert.equal(knifeTarget(round,{x:0,z:-3}),null);
  assert.equal(knifeStrike(round,kit,{x:0,z:-3},1000).ok,false);
  const r=knifeStrike(round,kit,{x:0,z:-1.2},1000);
  assert.ok(r.ok,'in reach');assert.ok(!(e.health>0),'unaware guard from behind goes down');
  assert.equal(knifeStrike(round,kit,{x:0,z:-1.2},1100).reason,'cooldown');
});
test('smoke: 2 charges replace the launch tool; a cloud blocks guard sight both ways and expires',()=>{
  const {round,st}=setup('kit-smoke'),e=lone(round);
  initTool(round,infilSmokeLaunch());
  assert.equal(round.tool.kind,'smoke');assert.equal(round.tool.charges,INFIL_SMOKE.charges);assert.equal(toolDef(INFIL_SMOKE.id),INFIL_SMOKE);
  assert.equal(RULES.tools.defs[INFIL_SMOKE.id],undefined,'base shop tool list untouched');
  const p={x:0,z:3},obs=stealthObstacles(round.level);round.gameNow=0;
  assert.ok(guardSees(e,p,obs,round),'in the cone, clear line');
  assert.ok(throwTool(round,p,p,0));assert.equal(round.tool.charges,1);
  round.gameNow=100;assert.ok(inSmoke(round,p,100));assert.equal(guardSees(e,p,obs,round),false,'inside smoke: invisible');
  // a cloud between the two blocks the line too
  assert.ok(smokeBlocks(round,{x:0,z:0},{x:0,z:6},100));
  // standing in smoke right in front of the guard for 3 s: meter never fills
  run(round,st,p,100,3000,{moving:true});assert.notEqual(e.stealth.state,'alert');
  stepTools(round,INFIL_SMOKE.durationMs+50);round.gameNow=INFIL_SMOKE.durationMs+50;
  assert.equal(round.toolFx.smokes.length,0,'expired');assert.ok(guardSees(e,p,obs,round));
});
test('smoke blinds cameras too',()=>{
  const {round,g}=setup('kit-cam'),c=g.cameras[0];initTool(round,infilSmokeLaunch());
  const t0=GADGETS.camPeriodMs*(1-c.phase)%GADGETS.camPeriodMs,p={x:c.x+Math.sin(c.base)*3,z:c.z+Math.cos(c.base)*3};
  const obs=[...round.level.walls];
  assert.ok(cameraSees(c,p,obs,t0,round));
  throwTool(round,p,p,t0);assert.equal(cameraSees(c,p,obs,t0+10,round),false);
});
test('hunt wave: the first vault loot sends 3 hunters from the far back corner, tracking you live; only once per room',()=>{
  const {round,st,level}=setup('kit-hunt');
  for(const e of level.enemies)if(e.stealth){e.x=-60;e.z=60;e.stealth.state='asleep';}
  const vault=INFIL_PROTECTED[0],boxes=level.lootBoxes.filter(b=>b.infilProtected==='vault');
  assert.equal(boxes.length,3,'all three vault boxes are protected');assert.ok(level.infilProtected?.length,'level carries the protected rooms');
  const p={x:15.4,z:-29.2};
  let ev=stepStealth(round,st,p,0,.05);assert.ok(!ev.some(x=>x.type==='hunt-warning'),'nothing before loot');
  boxes[0].collected=true;round.gameNow=100;ev=stepStealth(round,st,p,100,.05);
  const warn=ev.find(x=>x.type==='hunt-warning');assert.ok(warn,'warned');assert.equal(warn.count,3);
  const far=huntSpawnPoint(vault,p);assert.ok(Math.hypot(far.x-p.x,far.z-p.z)>5,'spawns in the far corner, not on you');
  assert.equal(st.alarm,null,'the hunt wave is not the alarm itself');
  let hunters=[];for(let t=150;t<100+STEALTH.hunt.warnMs+3*STEALTH.hunt.staggerMs+100;t+=50){round.gameNow=t;for(const x of stepStealth(round,st,p,t,.05))if(x.type==='hunters')hunters.push(...x.enemies);}
  assert.equal(hunters.length,3);assert.ok(hunters.every(h=>h.infilHunter&&['hunt','alert'].includes(h.stealth.state)));
  boxes[1].collected=true;ev=stepStealth(round,st,p,5000,.05);assert.ok(!ev.some(x=>x.type==='hunt-warning'),'once per room');
});
test('waiting is never safe after protected loot: standing still, a hunter is on you within 8 s',()=>{
  const {round,st,level}=setup('kit-camp');
  for(const e of level.enemies)if(e.stealth){e.x=-60;e.z=60;e.stealth.state='asleep';}
  const p={x:15.4,z:-29.2};level.lootBoxes.find(b=>b.infilProtected==='vault').collected=true;
  let seenAt=null;
  for(let t=0;t<8000&&seenAt==null;t+=50){round.gameNow=t;stepStealth(round,st,p,t,.05);if(level.enemies.some(e=>e.infilHunter&&e.stealth.state==='alert'))seenAt=t;}
  assert.ok(seenAt!=null&&seenAt<8000,`a hunter spots the camper (at ${seenAt} ms)`);
});
