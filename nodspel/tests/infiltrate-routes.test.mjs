// PRB-14 INFILTRATE both-routes sim-bot: a headless bot plays the real floor (stealth brain + gadgets +
// doors) twice. QUIET sneaks Barracks -> duct (timing the blinking lasers, JACK when stuck) -> gate ->
// hangar and must extract with the keycard run and NO alarm. LOUD walks the short way through Control,
// shoots what sees it, hack-opens the vault (loudly), trips the alarm and must still extract with its loot.
// (Guards don't shoot back in this sim; it checks routes and systems, not combat balance.)
import test from 'node:test';
import assert from 'node:assert/strict';
import {createRound,hitEnemy,doorSolids,stepDoors} from '../round.js';
import {initDepthRound,inDepthExtract} from '../depth-raid.js';
import {stepStealth,takedownCandidate,queueAlert,coneRangeOf,STEALTH,guardUnaware} from '../stealth.js';
import {stepGadgets,tryJack,laserOn,laserWarn,cameraFacing,GADGETS} from '../infiltrate-gadgets.js';
import {movePlayer,traceTargets} from '../physics.mjs';
import {inSightCone,angleDiff,angleTo} from '../encounters.js';
import {INFIL_START,INFIL_EXIT} from '../infiltrate-level.js';
import {initTool,throwTool,stepTools,smokeBlocks} from '../tools.js';
import {createInfilKit,activeWeapon,swapWeapon,autoSwapIfDry,kitDry,ammoLeft,shotAlertRadius,knifeStrike,infilSmokeLaunch,INFIL_KIT} from '../infiltrate-kit.js';

const DT=.05,R=.35;
export const QUIET=[{x:-2,z:-4.5},{x:-2,z:-9},{x:-3.6,z:-15},{x:-4,z:-19},{x:-4,z:-24},{x:-4.9,z:-29.4},{x:-4,z:-24},{x:-4,z:-19},
  {x:1,z:-12},{x:6,z:-9.4},{x:6,z:-3},{x:13,z:-3},{x:16.4,z:-2.2},{x:17,z:-.4},{x:17,z:1.6},{x:20.4,z:7}, INFIL_EXIT];
export const LOUD=[{x:-2,z:-4.5},{x:-2,z:-9},{x:-3.6,z:-15},{x:-4,z:-19},{x:-4,z:-24},{x:-4.9,z:-29.4},{x:-4,z:-24},{x:-4,z:-19},
  {x:5,z:-14},{x:10,z:-14},{x:17,z:-15},{x:18,z:-19},{x:18,z:-19.9,hack:true},{x:18,z:-24},{x:15.4,z:-29.2},{x:18,z:-24},{x:18,z:-19},
  {x:16,z:-11},{x:16,z:-6},{x:16.6,z:-2.2},{x:17,z:-.4},{x:17,z:1.6},{x:20.4,z:7},INFIL_EXIT];

// opts.kit: shots spend the real INFILTRATE kit (MP first when loud, auto-hop, knife when dry) and alert by gun.
// opts.smoke: the quiet bot drops smoke instead of waiting when a cone blocks the way.
export function play(route,loud,opts={}){
  const round=createRound(`routes-${loud?'loud':'quiet'}`,0);initDepthRound(round,true,0,{infiltrate:true,infilLevel:opts.level??1,infilStyle:opts.style});
  const level=round.level,st=round.stealth,g=round.gadgets;round.bag??={};
  const kit=(opts.kit||opts.pistol)?createInfilKit(opts.style==='combat'):null;if(kit&&loud)swapWeapon(kit);if(opts.smoke)initTool(round,infilSmokeLaunch());
  let shots=0,knifed=0,smokes=0,waitedTotal=0;const waitedBy={};
  // opts.fight: alert guards within 6.5 m with a clear line hurt back (12 per 2 s after a 0.6 s windup, heavy 16); one medkit at <=40 HP
  let hp=100,hpMin=100,hits=0,died=false,medkits=1;const lootAt={};const nextHit=new Map();
  const p={...level.start};let t=0,i=0,waited=0,td=null,lastShot=-1e9,tripped=null,jacks=0,kills=0,takedowns=0,detected=0;
  const solids=()=>[...level.walls,...level.boxes,...doorSolids(level)];
  const walls=()=>[...level.walls,...doorSolids(level)];
  const clear=(a,b,obs)=>!traceTargets(a,b,obs,[]);
  const danger=q=>{
    const obs=solids();
    for(const e of level.enemies){const s=e.stealth;if(!s||!(e.health>0)||['asleep','groggy','dead'].includes(s.state))continue;
      const d=Math.hypot(q.x-e.x,q.z-e.z);if(d<1.4&&!smokeBlocks(round,e,q,t))return 'guard';
      if(inSightCone(e,q,coneRangeOf(e,round)+1,STEALTH.coneHalfDeg+12)&&clear(e,q,obs)&&!smokeBlocks(round,e,q,t))return 'guard';}
    for(const c of g.cameras){if(t<c.blindUntil)continue;for(const ahead of [0,500]){const f=cameraFacing(c,t+ahead);
      if(Math.hypot(q.x-c.x,q.z-c.z)<GADGETS.camRange+.6&&angleDiff(f,angleTo(c,q))<(GADGETS.camHalfDeg+10)*Math.PI/180&&clear(c,q,obs)&&!smokeBlocks(round,c,q,t))return 'camera';}}
    for(const l of g.lasers){const near=segD(q,l.a,l.b)<.6;if(near&&(laserOn(l,t)||laserWarn(l,t)<550))return 'laser';}
    return false;
  };
  for(;t<300000;t+=DT*1000){
    // opts.escape: once protected loot is in the bag the bot stops tiptoeing and runs for the exit (shooting what is onto it)
    const L=loud||(opts.escape&&(!!st.alarm||level.lootBoxes.some(b=>b.infilProtected&&b.collected)));
    // pickups (bag + keycard), doors, extract
    for(const b of level.lootBoxes)if(!b.collected&&Math.hypot(b.x-p.x,b.z-p.z)<.9){b.collected=true;if(b.infilProtected)(lootAt[b.infilProtected]??=t);if(b.infilColor)(lootAt['card-'+b.infilColor]??=t);if(b.key)(round.keys??=[]).push(b.key);else if(b.item==='ammo_pack'&&kit)activeWeapon(kit).reserve+=b.ammoRounds??4;else if(b.item==='medkit')medkits++;else round.bag[b.item]=(round.bag[b.item]??0)+1;}
    stepDoors(round,p,t);
    if(i>=route.length-1&&inDepthExtract(round,p))break;
    const goal=route[Math.min(i,route.length-1)];
    let moving=false,running=false;
    const cand=takedownCandidate(round,p);
    if(!L&&cand){td=td?.id===cand.id?td:{id:cand.id,at:t};if(t-td.at>=STEALTH.takedownMs){hitEnemy(round,cand.id,t,99,p);takedowns++;td=null;}}
    else{
      td=null;
      const dx=goal.x-p.x,dz=goal.z-p.z,d=Math.hypot(dx,dz);
      if(d<.3){if(goal.hack&&level.doors.find(x=>x.infilVaultDoor).locked){/* stand still: hold-hack */}else{i++;opts.onWp?.(i,p,t);}}
      else{
        const sp=L?3.6:2.4,step=Math.min(d,sp*DT),q={x:p.x+dx/d*step,z:p.z+dz/d*step};
        const why=L?false:danger(q);
        if(!why){const n=movePlayer(p,{x:q.x-p.x,z:q.z-p.z},solids(),level.floors,R);moving=Math.hypot(n.x-p.x,n.z-p.z)>.001;p.x=n.x;p.z=n.z;running=L;waited=0;}
        else{waited+=DT;waitedTotal+=DT;waitedBy[why]=(waitedBy[why]??0)+DT;
          const ahead={x:p.x+dx/d*Math.min(d,2.2),z:p.z+dz/d*Math.min(d,2.2)};
          if(opts.smoke&&why!=='laser'&&waited>(opts.smokeAfter??.6)&&round.tool?.charges>0&&throwTool(round,p,ahead,t)){smokes++;waited=0;}
          else if(opts.pistol&&why==='guard'&&waited>(opts.pistolAfter??4)&&ammoLeft(kit.weapons.pistol)>0&&t-lastShot>=INFIL_KIT.pistol.stats.shotIntervalMs){
            let tg=null,bd=7;for(const e of level.enemies){if(!e.stealth||!(e.health>0)||['asleep','groggy'].includes(e.stealth.state))continue;const dd=Math.hypot(e.x-p.x,e.z-p.z);
              if(dd<bd&&clear(p,e,walls())&&(inSightCone(e,q,coneRangeOf(e,round)+1,STEALTH.coneHalfDeg+12)||dd<1.4)){tg=e;bd=dd;}}
            if(tg){const w=kit.weapons.pistol;if(w.ammo>0)w.ammo--;else w.reserve--;shots++;lastShot=t;queueAlert(st,p,t,'shot',INFIL_KIT.pistol.alertRadius);if(hitEnemy(round,tg.id,t,1,p)&&!(tg.health>0))kills++;waited=Math.min(waited,4.5);}}
          else if(waited>3&&t>=g.jackReadyAt&&tryJack(round,g,p,t).ok){jacks++;waited=0;}}
      }
    }
    // LOUD: shoot any guard that is onto us
    if(L&&t-lastShot>300)for(const e of level.enemies){if(!e.stealth||!(e.health>0)||e.stealth.state==='asleep')continue;
      if(Math.hypot(e.x-p.x,e.z-p.z)<8&&clear(p,e,walls())&&(!guardUnaware(e)||inSightCone(e,p,coneRangeOf(e,round),STEALTH.coneHalfDeg))){
        if(kit){
          if(ammoLeft(activeWeapon(kit))<=0)autoSwapIfDry(kit);
          if(kitDry(kit)){if(Math.hypot(e.x-p.x,e.z-p.z)<=INFIL_KIT.knife.reach){const r=knifeStrike(round,kit,p,t);if(r.ok){knifed++;lastShot=t;queueAlert(st,p,t,'knife',INFIL_KIT.knife.alertRadius);if(!(e.health>0))kills++;}}break;}
          const w=activeWeapon(kit),gap=INFIL_KIT[kit.active].stats.shotIntervalMs;if(t-lastShot<gap)break;
          if(w.ammo>0)w.ammo--;else w.reserve--;shots++;lastShot=t;queueAlert(st,p,t,'shot',shotAlertRadius(kit));
          if(hitEnemy(round,e.id,t,1,p)&&!(e.health>0))kills++;break;}
        lastShot=t;queueAlert(st,p,t,'shot');if(hitEnemy(round,e.id,t,e.infilHeavy?1:2,p)&&!(e.health>0))kills++;break;}}
    if(opts.fight){
      for(const e of level.enemies){
        if(!e.stealth||!(e.health>0)||e.stealth.state!=='alert'){nextHit.delete(e.id);continue;}
        if(Math.hypot(e.x-p.x,e.z-p.z)>6.5||!clear(e,p,walls())||smokeBlocks(round,e,p,t)){nextHit.delete(e.id);continue;}
        if(!nextHit.has(e.id))nextHit.set(e.id,t+600);
        if(t>=nextHit.get(e.id)){nextHit.set(e.id,t+2000);hp-=e.infilHeavy?16:12;hits++;hpMin=Math.min(hpMin,hp);}
      }
      if(hp<=40&&medkits>0&&hp>0){medkits--;hp=Math.min(100,hp+50);}
      if(hp<=0){died=true;break;}
    }
    round.gameNow=t;if(opts.smoke)stepTools(round,t);stepStealth(round,st,p,t,DT,{moving,running});
    stepGadgets(round,g,st,p,t,DT,{moving,running});
    if(!L&&!detected)for(const e of level.enemies)if(e.health>0&&e.stealth&&['alert','hunt'].includes(e.stealth.state))detected=e.id;
    if(st.alarm&&!tripped)tripped={reason:st.alarm.reason,at:t,where:{...p},wp:i};
  }
  return {lootAt:Object.fromEntries(Object.entries(lootAt).map(([k,v])=>[k,Math.round(v/1000)])),cardsGot:level.lootBoxes.filter(b=>b.infilCard&&b.collected).map(b=>b.infilColor),keys:[...(round.keys??[])],doorsOpen:level.doors.filter(d=>!d.locked).map(d=>d.id),medkits,extracted:inDepthExtract(round,p),t,alarm:st.alarm,tripped,bag:{...round.bag},keysUsed:!level.doors.find(d=>d.infilGate)?.locked,
    vaultOpen:!level.doors.find(d=>d.infilVaultDoor).locked,jacks,kills,takedowns,detected,wp:i,p:{...p},
    shots,knifed,smokes,waited:waitedTotal,waitedBy,ammoLeft:kit?ammoLeft(kit.weapons.pistol)+ammoLeft(kit.weapons.mp):null,hunters:level.enemies.filter(e=>e.infilHunter).length,hpMin,hits,died,rebuilt:level.enemies.filter(e=>String(e.id).includes('~')).length,hp};
}
function segD(p,a,b){const vx=b.x-a.x,vz=b.z-a.z,l2=vx*vx+vz*vz||1,u=Math.max(0,Math.min(1,((p.x-a.x)*vx+(p.z-a.z)*vz)/l2));return Math.hypot(p.x-a.x-vx*u,p.z-a.z-vz*u);}

test('QUIET route: keycard, duct, gate, hangar -- extracts with no alarm',()=>{
  const r=play(QUIET,false);
  assert.equal(r.alarm,null,`no alarm on the quiet route: ${JSON.stringify(r.tripped)} ${JSON.stringify(r)}`);
  assert.ok(r.keysUsed,'keycard opened the gate');
  assert.ok(r.extracted,`extracted: ${JSON.stringify(r)}`);
  assert.ok(r.t<240000,'well inside the sim cap');
  assert.equal(r.detected,0,'quiet route: zero detections');
});
test('LOUD route: Control, hacked vault, alarm -- still extracts and keeps the bag',()=>{
  const r=play(LOUD,true);
  assert.ok(r.alarm,'the loud route raises the alarm');
  assert.ok(r.vaultOpen,'vault hacked open');
  assert.ok(r.bag.encrypted_drive>=1,`vault loot carried: ${JSON.stringify(r.bag)}`);
  assert.ok(r.extracted,`extracted: ${JSON.stringify(r)}`);
  assert.ok(r.bag.encrypted_drive>=1,'the alarm never takes the loot');
  assert.ok(r.t-r.alarm.at<STEALTH.alarm.lockdownMs,`escapes before the hangar seals (${Math.round((r.t-r.alarm.at)/1000)} s after the alarm)`);
});

// PR7 toolkit sims (both routes): the kit is enough for an aggressive run, and smoke beats waiting on the quiet one.
test('AGGRESSIVE kit route: MP-first through Control and the vault, hunt wave answered, out in the 3-5 min band or faster',()=>{
  const r=play(LOUD,true,{kit:true});
  assert.ok(r.extracted,`extracted: ${JSON.stringify(r)}`);
  assert.equal(r.hunters,3,'looting the vault sent the hunt wave');
  assert.ok(r.bag.encrypted_drive>=1,'kept the vault loot');
  assert.ok(r.shots<=INFIL_KIT.pistol.total+INFIL_KIT.mp.total,'never more shots than the kit holds');
  assert.ok(r.t<300000,`inside 5 min (${Math.round(r.t/1000)} s)`);
});
test('QUIET + smoke: dropping smoke instead of waiting is faster and still unseen -- waiting is never the best move',()=>{
  const wait=play(QUIET,false),smoke=play(QUIET,false,{smoke:true});
  assert.ok(smoke.extracted,`extracted: ${JSON.stringify(smoke)}`);
  assert.equal(smoke.alarm,null,`no alarm: ${JSON.stringify(smoke.tripped)}`);
  assert.ok(smoke.smokes>=1,'used smoke');
  assert.ok(smoke.t<=wait.t,`smoke ${Math.round(smoke.t/1000)} s beats waiting ${Math.round(wait.t/1000)} s`);
  assert.ok(smoke.waited<wait.waited,'less time standing still');
});

// ---- Level 2 "Tryckkärlet" ----
const p2=(x,z,o={})=>({x,z,...o});
export const L2_BYPASS=[p2(-2,0),p2(3,0),p2(7,0),p2(7,6),p2(7,11),p2(7,14),p2(12,16),p2(18,16),p2(24,16),p2(31,16),p2(32,12),p2(32,5),p2(33.4,2.6),p2(36.6,.6),p2(38,0),p2(44,0)];
export const L2_ARCHIVE=[p2(-2,0),p2(3,0),p2(7,0),p2(13,0),p2(18,0),p2(23,.5),p2(25,-2),p2(25,-8.4,{hack:true}),p2(25,-15),p2(22,-17.6),p2(25,-9),p2(25,-3),p2(30,2.7),p2(33.4,2.6),p2(36.6,.6),p2(38,0),p2(44,0)];
const L2_DIRECT=[p2(-2,0),p2(3,0),p2(7,0),p2(13,0),p2(18,0),p2(26,0),p2(33,0),p2(38,0),p2(44,0)];
const vaultN=r=>(r.bag.encrypted_drive||0)+(r.bag.power_relay||0)+(r.bag.rifle_marksman||0);
const TOOLS={level:2,smoke:true,pistol:true,escape:true,kit:true,fight:true};

test('L2 ARCHIVE with the kit: quiet door, loot taken, hunters answered, out alive in under 2 min',()=>{
  const r=play(L2_ARCHIVE,false,TOOLS);
  assert.ok(r.extracted,'extracted');
  assert.equal(r.alarm,null,'no alarm');
  assert.ok(vaultN(r)>=1,'archive loot kept');
  assert.ok(r.hunters>=4,'hunt wave from behind');
  assert.ok(r.t<120000,`took ${r.t}`);
  assert.ok(r.waited<20,'waiting is a small part of the run');
});
test('L2 BYPASS (side room, duct, laser): extracts alive, may be seen at the exit but is never stuck',()=>{
  const r=play(L2_BYPASS,false,TOOLS);
  assert.ok(r.extracted);assert.ok(!r.died);assert.equal(vaultN(r),0);
  assert.ok(r.t<120000);
});
test('L2 AGGRESSIVE: MP straight down the corridor, guards fight back, extracts alive in under a minute',()=>{
  const r=play(L2_DIRECT,true,{level:2,kit:true,fight:true});
  assert.ok(r.extracted);assert.ok(!r.died);
  assert.ok(r.hpMin<100,'fight-back costs health');assert.ok(r.hits>=1);
  assert.ok(r.t<60000);
});
test('L2 LOUD at the Archive: an alarm before the door opens seals it -- no loot, the way out stays open',()=>{
  const r=play(L2_ARCHIVE,true,{level:2,kit:true,fight:true});
  assert.equal(vaultN(r),0);
  assert.ok(r.alarm);
});
test('L2 no tools: waiting and walking alone cannot finish it -- the level makes you use the kit',()=>{
  for(const route of [L2_ARCHIVE,L2_BYPASS]){
    const r=play(route,false,{level:2});
    assert.ok(!r.extracted,'a tool-less quiet run should stall');
  }
});

// ---- Level 3 "Colour Cards" ----
export const L3_SPINE=[p2(-2,0),p2(3,0),p2(8,0),p2(13,0),p2(15.6,0,{hack:true}),p2(19,0),p2(24,0.2),p2(30,0),p2(36,0),p2(40,0),p2(44,0),p2(50,0),p2(56,0),p2(60,0),p2(64,0),p2(70,0),p2(74,0),p2(78,0),p2(82,0)];
// every card, every colour room, the long walk back to the red kit room, then out
export const L3_FULL=[p2(-2,0),p2(3,0),p2(9,5),p2(12.8,7.2),p2(13,2),p2(13,0),p2(15.6,0,{hack:true}),p2(19,0),p2(24,0.2),p2(28,1),p2(28,6),p2(28,9.6),p2(28,12.6),p2(24.2,13.2),p2(24.2,17.2),p2(28,14),p2(29.4,14),p2(31.6,14),p2(32.6,17.1),p2(31.6,14),p2(28.4,13.4),p2(28,9.6),p2(28,5),p2(30,0),p2(36,0),p2(40,0),p2(44,0),p2(50,-2),p2(50,-8.6),p2(50,-12.4),p2(47,-17),p2(46.4,-17.6),p2(53.6,-17.6),p2(50,-14),p2(50,-8),p2(50,-3),p2(52,0),p2(56,0),p2(60,0),p2(64,0),p2(68,-1),p2(71,-3),p2(72.6,-3.6),p2(71,-1),p2(68,0),p2(64,0),p2(60,0),p2(56,0),p2(50,0),p2(44,0),p2(40,0),p2(36,0),p2(30,0),p2(24,0.2),p2(19,0),p2(15.6,0),p2(13,0),p2(8,-2),p2(7,-8),p2(7,-12.6),p2(7,-17),p2(5,-19.4),p2(8.6,-19.4),p2(10.4,-16),p2(4,-16),p2(7,-12),p2(7,-8),p2(8,0),p2(13,0),p2(19,0),p2(24,0.2),p2(30,0),p2(36,0),p2(40,0),p2(44,0),p2(50,0),p2(56,0),p2(60,0),p2(64,0),p2(70,0),p2(74,0),p2(78,0),p2(82,0)];
const TOOLS3={level:3,smoke:true,pistol:true,escape:true,kit:true,fight:true};
const roomLoot=(r,room)=>r.lootAt[room]!==undefined;

test('L3 SPINE with the kit: blast door, four halls, out alive; the alarm may come but the hangar lock never beats a 54 s run',()=>{
  const r=play(L3_SPINE,false,TOOLS3);
  assert.ok(r.extracted&&!r.died);assert.ok(r.t<120000,`took ${r.t}`);assert.ok(r.t>=25000,'not a corridor stroll');
});
test('L3 FULL (bot, kit, pistol-first): all three cards, blue+green+red rooms looted, the walk back to RED, out alive -- at least 2 min',()=>{
  const r=play(L3_FULL,false,{...TOOLS3,smokeAfter:.6,pistolAfter:2});
  assert.ok(r.extracted&&!r.died,JSON.stringify({x:r.extracted,t:r.t,hp:r.hp}));
  for(const c of ['blue','green','red'])assert.ok(r.cardsGot.includes(c),'card '+c);
  assert.ok(roomLoot(r,'green')&&roomLoot(r,'red'),'both protected rooms looted');
  assert.ok(r.lootAt.red>r.lootAt['card-red']+15,'the red room comes well after the red card (the walk back)');
  assert.ok(r.t>=120000,`a full run is long: ${r.t}`);assert.ok(r.hunters>=7,'both hunt waves came');
});
test('L3 alarm before the red card is used: the red room is sealed -- the kit is gone for that raid',()=>{
  const r=play(L3_FULL,false,{...TOOLS3,smokeAfter:1.2,pistolAfter:.8});
  assert.ok(r.cardsGot.includes('red'),'it did get the red card');assert.ok(!roomLoot(r,'red'),'but the room was sealed by then');assert.ok(!r.extracted||r.t>0);
});
test('L3 AGGRESSIVE: MP down the spine, fight-back, extracts alive inside a minute; no tools and no waiting trick finishes quietly',()=>{
  const r=play(L3_SPINE,true,{level:3,kit:true,fight:true});assert.ok(r.extracted&&!r.died);assert.ok(r.t<60000);assert.ok(r.hits>=1);
  const n=play(L3_SPINE,false,{level:3});assert.ok(!n.extracted,'tool-less quiet run stalls');
});
test('L3 COMBAT style: the full route needs no cards, takes no alarm, ends alive; level 2 combat likewise',()=>{
  const r=play(L3_FULL,true,{level:3,style:'combat',kit:true,fight:true});
  assert.ok(r.extracted&&!r.died,JSON.stringify({x:r.extracted,t:r.t,hp:r.hp,wp:r.wp}));assert.equal(r.alarm,null);assert.ok(r.cardsGot.length===3&&roomLoot(r,'red'));assert.ok(r.t>=60000);
  const c2=play(L2_ARCHIVE,true,{level:2,style:'combat',kit:true,fight:true});assert.ok(c2.extracted&&!c2.died);assert.equal(c2.alarm,null);assert.ok(vaultN(c2)>=1);
});
