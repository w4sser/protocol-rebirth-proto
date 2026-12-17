// PRB-12 PR1: Depth Raid playable in the Archipelago via ?area=archipelago&depth=1. Inter-area
// links are timber bridges (ARCH_LINK_WIDTH, >= BRIDGE_MIN_WIDTH), not bunker LINK_WIDTH halls.
// Mirrors the equivalent Bunker coverage in depth-raid.test.mjs's stitching/door tests, retargeted
// at the archipelago-specific link geometry this PR adds.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {walkMap} from '../encounters.js';
import {RULES} from '../levels.js';
import {BRIDGE_MIN_WIDTH} from '../bridge-flow.mjs';
import {createRound} from '../round.js';
import {generateDepthLevel,depthModeEnabled,depthDoor,areaAt,initDepthRound,stepDepthRaid,
  LINK_WIDTH,ARCH_LINK_WIDTH} from '../depth-raid.js';

const SEEDS=['arch-probe','arch-alpha','arch-bravo','arch-charlie','arch-delta','arch-echo','arch-foxtrot'];

function tryNear(walk,p){
  if(walk(p))return true;
  for(let i=0;i<16;i++){
    const a=i*Math.PI/8,q={x:p.x+Math.cos(a)*1.2,z:p.z+Math.sin(a)*1.2};
    if(walk(q))return true;
  }
  return false;
}
function bridgeFloorsOf(level){return (level.floors??[]).filter(f=>f.depthLink&&f.dir);}
function crossWidth(f){return f.dir.x?f.d:f.w;}

test('?area=archipelago&depth=1: archipelago defaults OFF, bunker defaults ON, the override forces it, FTUE/intro never Depth', () => {
  assert.equal(depthModeEnabled({area:'archipelago'}),false,'archipelago must not default to Depth Raid');
  assert.equal(depthModeEnabled({area:'bunker'}),true,'bunker keeps defaulting to Depth Raid');
  assert.equal(depthModeEnabled({area:'archipelago',depthParam:'1'}),true,'?depth=1 forces Depth on Archipelago');
  assert.equal(depthModeEnabled({area:'archipelago',depthParam:'0'}),false);
  assert.equal(depthModeEnabled({area:'archipelago',ftue:true,depthParam:'1'}),false,'FTUE never goes Depth');
  assert.equal(depthModeEnabled({area:'archipelago',intro:true,depthParam:'1'}),false,'intro never goes Depth');
  assert.equal(depthModeEnabled({area:'town',depthParam:'1'}),true,'the override still reaches town too');
});

test('same seed produces a deterministic archipelago depth layout (rooms, bridges, doors)', () => {
  for(const seed of SEEDS){
    const a=generateDepthLevel(seed,{area:'archipelago'});
    const b=generateDepthLevel(seed,{area:'archipelago'});
    assert.deepEqual(a.rooms.map(r=>({x:r.x,z:r.z,w:r.w,d:r.d,depthArea:r.depthArea})),
      b.rooms.map(r=>({x:r.x,z:r.z,w:r.w,d:r.d,depthArea:r.depthArea})),`${seed} room layout`);
    assert.deepEqual(bridgeFloorsOf(a).map(f=>({x:f.x,z:f.z,w:f.w,d:f.d,dir:f.dir})),
      bridgeFloorsOf(b).map(f=>({x:f.x,z:f.z,w:f.w,d:f.d,dir:f.dir})),`${seed} bridge floors`);
    assert.deepEqual(a.doors.map(d=>({id:d.id,x:d.x,z:d.z,w:d.w,locked:d.locked})),
      b.doors.map(d=>({id:d.id,x:d.x,z:d.z,w:d.w,locked:d.locked})),`${seed} doors`);
  }
});

test('the stitched archipelago level carries archipelago/area flags, three areas and two locked inter-area doors', () => {
  for(const seed of SEEDS){
    const L=generateDepthLevel(seed,{area:'archipelago'});
    assert.equal(L.archipelago,true,seed);
    assert.equal(L.area,'archipelago',seed);
    const areas=[...new Set(L.rooms.map(r=>r.depthArea))].sort();
    assert.deepEqual(areas,[1,2,3],seed);
    const doors=(L.doors??[]).filter(d=>d.depth);
    assert.equal(doors.length,2,seed);
    for(const d of doors){
      assert.equal(d.locked,true,`${seed} ${d.id} should start locked`);
      assert.ok(typeof d.depthAreaFrom==='number'&&typeof d.depthAreaTo==='number',seed);
      assert.equal(d.depthAreaTo,d.depthAreaFrom+1,seed);
    }
  }
});

test('every inter-area archipelago link is a wide, dir-tagged bridge, never a bunker LINK_WIDTH hall', () => {
  for(const seed of SEEDS){
    const L=generateDepthLevel(seed,{area:'archipelago'});
    const bridges=bridgeFloorsOf(L);
    assert.ok(bridges.length>=2,`${seed} expected at least one bridge segment per inter-area link`);
    for(const f of bridges){
      const cross=crossWidth(f);
      assert.ok(cross>=BRIDGE_MIN_WIDTH-1e-9,`${seed} bridge at ${f.x},${f.z} is ${cross}m wide, want >= ${BRIDGE_MIN_WIDTH}`);
      assert.ok(cross>LINK_WIDTH+1e-9,`${seed} bridge at ${f.x},${f.z} is only ${cross}m wide, a bunker LINK_WIDTH (${LINK_WIDTH}) hall`);
      assert.ok(f.dir&&(f.dir.x!==0||f.dir.z!==0),`${seed} bridge at ${f.x},${f.z} has no dir`);
    }
    for(const link of L.depthLinks){
      assert.ok(link.w>=ARCH_LINK_WIDTH-1e-9,`${seed} link ${link.doorId} width ${link.w} < ${ARCH_LINK_WIDTH}`);
    }
  }
});

test('existing intra-area archipelago bridges (L2/L3) stay wide and unlocked', () => {
  for(const seed of SEEDS){
    const L=generateDepthLevel(seed,{area:'archipelago'});
    const intra=(L.floors??[]).filter(f=>f.dir&&!f.depthLink);
    assert.ok(intra.length>0,`${seed} expected at least one intra-area bridge`);
    const lockedDoors=(L.doors??[]).filter(d=>d.locked);
    for(const f of intra){
      const cross=crossWidth(f);
      assert.ok(cross>=BRIDGE_MIN_WIDTH-1e-9,`${seed} intra-area bridge at ${f.x},${f.z} is ${cross}m, want >= ${BRIDGE_MIN_WIDTH}`);
      assert.ok(cross>LINK_WIDTH+1e-9,`${seed} intra-area bridge at ${f.x},${f.z} narrower than a bunker hall`);
      for(const d of lockedDoors)assert.ok(Math.hypot(d.x-f.x,d.z-f.z)>Math.max(f.w,f.d)/2+0.5,
        `${seed} a locked door sits on the intra-area bridge at ${f.x},${f.z}`);
    }
  }
});

test('archipelago depth rooms/bridges never overlap, and crates/cover stay clear of every bridge mouth', () => {
  for(const seed of SEEDS){
    const L=generateDepthLevel(seed,{area:'archipelago'});
    for(const r of L.rooms)for(const q of L.rooms){
      if(r===q||r.depthArea>=q.depthArea)continue;
      assert.ok(Math.abs(r.x-q.x)>=(r.w+q.w)/2-0.05||Math.abs(r.z-q.z)>=(r.d+q.d)/2-0.05,`${seed} island overlap`);
    }
    for(const f of bridgeFloorsOf(L)){
      const hw=f.w/2,hd=f.d/2;
      for(const box of L.boxes??[]){
        const overlap=Math.abs(box.x-f.x)<hw+(box.w??0)/2-0.1&&Math.abs(box.z-f.z)<hd+(box.d??0)/2-0.1;
        assert.ok(!overlap,`${seed} a box sits on the bridge/mouth at ${f.x},${f.z}`);
      }
    }
  }
});

test('archipelago depth areas are each walkable from their own start to their own extract, locked doors block the next area until opened', () => {
  for(const seed of SEEDS){
    const L=generateDepthLevel(seed,{area:'archipelago'});
    assert.equal((L.depthExits??[]).length,3,seed);
    assert.equal((L.depthStarts??[]).length,3,seed);
    for(const exit of L.depthExits)assert.equal(areaAt(L,exit),exit.depthArea,`${seed} extract ${exit.depthArea} resolves to its own area`);
    for(const start of L.depthStarts)assert.equal(areaAt(L,start),start.depthArea,`${seed} start ${start.depthArea} resolves to its own area`);
    let walk=walkMap(L);
    assert.ok(tryNear(walk,L.start),`${seed} area 1 start is walkable`);
    assert.ok(tryNear(walk,L.depthExits[0]),`${seed} area 1 extract reachable from area 1 start`);
    assert.equal(tryNear(walk,L.depthStarts[1]),false,`${seed} area 2 should be sealed behind the locked door`);
    depthDoor(L,1).locked=false;walk=walkMap(L);
    assert.equal(tryNear(walk,L.depthStarts[1]),true,`${seed} area 2 opens once door 1 unlocks`);
    assert.ok(tryNear(walk,L.depthExits[1]),`${seed} area 2 extract reachable once area 2 opens`);
    assert.equal(tryNear(walk,L.depthStarts[2]),false,`${seed} area 3 still sealed`);
    depthDoor(L,2).locked=false;walk=walkMap(L);
    assert.equal(tryNear(walk,L.depthStarts[2]),true,`${seed} area 3 opens once door 2 unlocks`);
    assert.ok(tryNear(walk,L.depthExits[2]),`${seed} area 3 extract reachable once area 3 opens`);
  }
});

test('stepDepthRaid: walking onto an unlocked archipelago bridge actually enters the next area', () => {
  for(const seed of SEEDS.slice(0,3)){
    const round=createRound(seed,0);
    initDepthRound(round,true,0,{area:'archipelago'});
    assert.equal(round.level.archipelago,true,seed);
    assert.equal(round.depth.zone,1,seed);
    assert.equal(round.depth.extractOpen,true,seed);
    const door1=depthDoor(round.level,1);
    assert.equal(door1.locked,true,seed);
    const dest2=round.level.depthStarts.find(s=>s.depthArea===2);
    assert.equal(stepDepthRaid(round,1000,dest2),null,`${seed} still locked, no area change`);
    door1.locked=false;door1.openedAt=1000;door1.openedBy='clear';
    assert.equal(stepDepthRaid(round,1200,dest2),'area-entered',`${seed} crossing the open bridge enters area 2`);
    assert.equal(round.depth.zone,2,seed);
  }
});

test('generateDepthLevel({area:"bunker"}) regression: still bunker links, three areas, extractOpen contract untouched', () => {
  for(const seed of SEEDS.slice(0,3)){
    const L=generateDepthLevel(seed,{area:'bunker'});
    assert.equal(!!L.archipelago,false,seed);
    const doors=(L.doors??[]).filter(d=>d.depth);
    assert.equal(doors.length,2,seed);
    for(const d of doors)assert.equal(d.locked,true,seed);
    const bunkerLinks=(L.floors??[]).filter(f=>f.depthLink&&f.dir);
    for(const f of bunkerLinks){
      const cross=f.dir.x?f.d:f.w;
      assert.ok(Math.abs(cross-LINK_WIDTH)<1e-6||cross<ARCH_LINK_WIDTH,`${seed} bunker link width ${cross} should stay at the 3.2m LINK_WIDTH`);
    }
    const areas=[...new Set(L.rooms.map(r=>r.depthArea))].sort();
    assert.deepEqual(areas,[1,2,3],seed);
    const round=createRound(seed,0);
    initDepthRound(round,true,0,{area:'bunker'});
    assert.equal(round.depth.extractOpen,true,seed);
  }
});


test('initDepthRound without opts.area follows the existing L1 map biome so a missed argument cannot restitch a bunker', () => {
  const round=createRound('arch-live-path',0);
  round.level.area='archipelago';
  round.level.archipelago=true;
  initDepthRound(round,true,0); // no opts.area — game.mjs used to call it this way
  assert.equal(round.level.archipelago,true);
  assert.equal(round.level.area,'archipelago');
  const links=(round.level.floors??[]).filter(f=>f.depthLink&&f.dir);
  assert.ok(links.length>=2,'expected inter-area bridges');
  for(const f of links)assert.ok(crossWidth(f)+1e-6>=BRIDGE_MIN_WIDTH,`live-path bridge too narrow: ${crossWidth(f)}`);
});

test('nodspel/game.mjs passes AREA_SEL into initDepthRound so the debug URL cannot drop the biome', () => {
  const src=readFileSync(new URL('../game.mjs',import.meta.url),'utf8');
  assert.match(src,/initDepthRound\(round,DEPTH_MODE,(?:Date\.now\(\)|raidWall\(\)|raidWall0),\{area:AREA_SEL[,}]/); // raidWall: docs/determinism.md
});

import {generateLevel} from '../levels.js';
import {planArchipelagoDepthDressing} from '../archipelago-depth-dressing.mjs';
import {propReservations} from '../props-placement.mjs';
import {archipelagoDepthMapSVG} from '../archipelago-depth-map.mjs';

test('Depth-only island dimensions, deterministic bounded dressing and clear gameplay space',()=>{
  for(const seed of SEEDS.slice(0,4)){
    const l=generateDepthLevel(seed,{area:'archipelago'});
    assert.deepEqual([1,2,3].map(n=>l.rooms.filter(r=>r.depthArea===n).length),[2,2,1]);
    for(const f of l.rooms){assert.ok(Math.max(f.w,f.d)>=28&&Math.max(f.w,f.d)<=36);assert.ok(Math.min(f.w,f.d)>=22);}
    for(const n of [1,2,3]){
      const node=generateLevel(n,seed,'archipelago',false,false);
      assert.ok(node.rooms.every(f=>Math.max(f.w,f.d)<28),'Node Raid keeps smaller islands');
    }
    const high=planArchipelagoDepthDressing(l),low=planArchipelagoDepthDressing(l,{quality:'low'});
    assert.deepEqual(high,planArchipelagoDepthDressing(generateDepthLevel(seed,{area:'archipelago'})));
    assert.ok(low.items.length<=high.items.length);
    for(const item of low.items)assert.ok(high.items.some(p=>JSON.stringify(p)===JSON.stringify(item)),'LOW is a HIGH subset');
    assert.ok(high.items.some(p=>p.profile==='coastal-life'),'mid-area coastal scene');
    const reservations=propReservations(l);
    for(const p of high.items)assert.equal(reservations.blocked(p.x,p.z,1.3),false);
    for(const [index,f] of l.floors.filter(f=>!f.dir).entries()){
      const props=high.items.filter(p=>p.region===index);
      assert.ok(props.length<=36);
      for(const p of props)assert.ok(Math.abs(p.x-f.x)>=f.w*.31||Math.abs(p.z-f.z)>=f.d*.31,'central 38% stays clear');
    }
    assert.ok(high.architecture.some(p=>l.floors.filter(f=>!f.dir)[p.islandIndex].depthArea===3),'inner military landmark');
    assert.ok(high.architecture.every(p=>l.floors.filter(f=>!f.dir)[p.islandIndex].depthArea>1),'outer stays natural');
    for(const exit of l.depthExits){
      assert.equal(exit.isExtractPier,true);
      assert.equal(exit.r,1.45);
      const pier=l.floors.find(f=>f.isExtractPier&&Math.abs(f.x-exit.x)<=f.w/2&&Math.abs(f.z-exit.z)<=f.d/2);
      assert.ok(pier?.dir,'extract is on timber floor');
      assert.ok(Math.abs(exit.x-pier.x)<=pier.w/2-exit.r&&Math.abs(exit.z-pier.z)<=pier.d/2-exit.r,'extract circle stays inside pier');
      assert.ok(Math.hypot(exit.cacheSpot.x-exit.x,exit.cacheSpot.z-exit.z)>1,'cache sits beside extract');
      for(const box of l.lootBoxes??[])assert.ok(Math.hypot(box.x-exit.x,box.z-exit.z)>exit.r+0.4,'loot stays off the extract pad');
    }
    const svg=archipelagoDepthMapSVG(l,{zone:1,clearedZones:[],extractOpen:true},l.start);
    assert.match(svg,/<svg/);assert.match(svg,/data-extract-area="1"/);assert.match(svg,/map-player/);assert.match(svg,/map-current/);assert.match(svg,/map-locked/);
    assert.ok((svg.match(/<rect/g)??[]).length>3,'spatial island and bridge footprints');
  }
});
