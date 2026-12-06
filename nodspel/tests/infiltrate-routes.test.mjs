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
  const round=createRound(`routes-${loud?'loud':'quiet'}`,0);initDepthRound(round,true,0,{infiltrate:true});
  const level=round.level,st=round.stealth,g=round.gadgets;round.bag??={};
  const kit=opts.kit?createInfilKit():null;if(kit&&loud)swapWeapon(kit);if(opts.smoke)initTool(round,infilSmokeLaunch());
  let shots=0,knifed=0,smokes=0,waitedTotal=0;const waitedBy={};
  const p={...INFIL_START};let t=0,i=0,waited=0,td=null,lastShot=-1e9,tripped=null,jacks=0,kills=0,takedowns=0,detected=0;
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
    for(const l of g.lasers){const near=segD(q,l.a,l.b)<.9;if(near&&(laserOn(l,t)||laserWarn(l,t)<700))return 'laser';}
    return false;
  };
  for(;t<300000;t+=DT*1000){
    // pickups (bag + keycard), doors, extract
    for(const b of level.lootBoxes)if(!b.collected&&Math.hypot(b.x-p.x,b.z-p.z)<.9){b.collected=true;if(b.key)(round.keys??=[]).push(b.key);else round.bag[b.item]=(round.bag[b.item]??0)+1;}
    stepDoors(round,p,t);
    if(i>=route.length-1&&inDepthExtract(round,p))break;
    const goal=route[Math.min(i,route.length-1)];
    let moving=false,running=false;
    const cand=takedownCandidate(round,p);
    if(!loud&&cand){td=td?.id===cand.id?td:{id:cand.id,at:t};if(t-td.at>=STEALTH.takedownMs){hitEnemy(round,cand.id,t,99,p);takedowns++;td=null;}}
    else{
      td=null;
      const dx=goal.x-p.x,dz=goal.z-p.z,d=Math.hypot(dx,dz);
      if(d<.3){if(goal.hack&&level.doors.find(x=>x.infilVaultDoor).locked){/* stand still: hold-hack */}else i++;}
      else{
        const sp=loud?3.6:2.4,step=Math.min(d,sp*DT),q={x:p.x+dx/d*step,z:p.z+dz/d*step};
        const why=loud?false:danger(q);
        if(!why){const n=movePlayer(p,{x:q.x-p.x,z:q.z-p.z},solids(),level.floors,R);moving=Math.hypot(n.x-p.x,n.z-p.z)>.001;p.x=n.x;p.z=n.z;running=loud;waited=0;}
        else{waited+=DT;waitedTotal+=DT;waitedBy[why]=(waitedBy[why]??0)+DT;if(opts.smoke&&why!=='laser'&&waited>.6&&round.tool?.charges>0&&throwTool(round,p,p,t)){smokes++;waited=0;}else if(waited>3&&t>=g.jackReadyAt&&tryJack(round,g,p,t).ok){jacks++;waited=0;}}
      }
    }
    // LOUD: shoot any guard that is onto us
    if(loud&&t-lastShot>300)for(const e of level.enemies){if(!e.stealth||!(e.health>0)||e.stealth.state==='asleep')continue;
      if(Math.hypot(e.x-p.x,e.z-p.z)<8&&clear(p,e,walls())&&(!guardUnaware(e)||inSightCone(e,p,coneRangeOf(e,round),STEALTH.coneHalfDeg))){
        if(kit){
          if(ammoLeft(activeWeapon(kit))<=0)autoSwapIfDry(kit);
          if(kitDry(kit)){if(Math.hypot(e.x-p.x,e.z-p.z)<=INFIL_KIT.knife.reach){const r=knifeStrike(round,kit,p,t);if(r.ok){knifed++;lastShot=t;queueAlert(st,p,t,'knife',INFIL_KIT.knife.alertRadius);if(!(e.health>0))kills++;}}break;}
          const w=activeWeapon(kit),gap=INFIL_KIT[kit.active].stats.shotIntervalMs;if(t-lastShot<gap)break;
          if(w.ammo>0)w.ammo--;else w.reserve--;shots++;lastShot=t;queueAlert(st,p,t,'shot',shotAlertRadius(kit));
          if(hitEnemy(round,e.id,t,1,p)&&!(e.health>0))kills++;break;}
        lastShot=t;queueAlert(st,p,t,'shot');if(hitEnemy(round,e.id,t,e.infilHeavy?1:2,p)&&!(e.health>0))kills++;break;}}
    round.gameNow=t;if(opts.smoke)stepTools(round,t);stepStealth(round,st,p,t,DT,{moving,running});
    stepGadgets(round,g,st,p,t,DT,{moving,running});
    if(!loud&&!detected)for(const e of level.enemies)if(e.health>0&&e.stealth&&['alert','hunt'].includes(e.stealth.state))detected=e.id;
    if(st.alarm&&!tripped)tripped={reason:st.alarm.reason,at:t,where:{...p},wp:i};
  }
  return {extracted:inDepthExtract(round,p),t,alarm:st.alarm,tripped,bag:{...round.bag},keysUsed:!level.doors.find(d=>d.infilGate).locked,
    vaultOpen:!level.doors.find(d=>d.infilVaultDoor).locked,jacks,kills,takedowns,detected,wp:i,p:{...p},
    shots,knifed,smokes,waited:waitedTotal,waitedBy,ammoLeft:kit?ammoLeft(kit.weapons.pistol)+ammoLeft(kit.weapons.mp):null,hunters:level.enemies.filter(e=>e.infilHunter).length};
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
