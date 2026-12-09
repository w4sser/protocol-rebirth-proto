// Bunker kit (assets/env/bunker/, v1.54): GLB dressing over the procedural Node Raid bunker.
// Collision always stays in level data; the kit only replaces visuals. Loader = town's loadKit
// (parallel limit, timeouts, retries, per-asset box stand-in); null if most of the kit fails.
import * as THREE from './vendor/three.module.js';
import {shellMesh,wallSolids} from './structure-shell.js?v=2.28.112';
import {renderWalls} from './render-walls.js?v=2.28.112';
import {loadKit,instance} from './town.js?v=2.28.112';
import {rngFrom} from './art.js?v=2.28.112';
import {fitStructure,groundPatchParts} from './environment-look.js?v=2.28.112';
import {loadSurfaceTextures,floorMesh,wallShellMesh,decalMesh,coverMesh,DECAL} from './bunker-surfaces.js?v=2.28.112';
import {bunkerTheme,isRockWall,rockMesh,clipToPlinth,rockLamps,edgeLineMesh,FORTET} from './bunker-rock.js?v=2.28.112';
// Mirrors assets/env/bunker/manifest.json approx_dimensions_m (tests keep them in sync).
export const BUNKER_DIMS={
  floor_concrete_2m_a:[2, 0.05, 2],
  floor_concrete_2m_b:[2, 0.05, 2],
  floor_concrete_2m_c:[2, 0.05, 2],
  floor_grate_2m:[2, 0.05, 2],
  wall_straight_2m_a:[2, 2.6, 0.3],
  wall_straight_2m_b:[2, 2.6, 0.3],
  wall_straight_2m_damaged:[2, 2.6, 0.3],
  wall_corner_in:[2.3, 2.6, 2.3],
  wall_corner_out:[2.3, 2.6, 2.3],
  wall_t:[2, 2.6, 2],
  wall_end:[0.3, 2.6, 0.6],
  wall_doorway_2m:[2, 2.6, 0.3],
  blast_door_open:[2, 2.4, 0.4],
  blast_door_closed:[2, 2.4, 0.4],
  pillar_square_a:[0.6, 2.6, 0.6],
  pillar_square_cracked:[0.6, 2.6, 0.6],
  node_terminal_idle:[1.2, 1.4, 1.2],
  node_terminal_shielded:[1.2, 1.4, 1.2],
  node_terminal_active:[1.2, 1.4, 1.2],
  shock_pad_off:[2, 0.06, 2],
  shock_pad_warn:[2, 0.06, 2],
  shock_pad_on:[2, 0.06, 2],
  extract_hatch_locked:[2.4, 2.2, 2.4],
  extract_hatch_open:[2.4, 2.2, 2.4],
  loot_crate_common:[0.8, 0.6, 0.6],
  loot_crate_uncommon:[0.9, 0.7, 0.6],
  loot_crate_rare:[0.9, 0.7, 0.6],
  loot_crate_epic:[0.9, 0.7, 0.6],
  loot_crate_legendary:[0.9, 0.7, 0.6],
  cover_low_barrier_a:[2, 0.9, 0.6],
  cover_low_barrier_broken:[2, 0.9, 0.6],
  cover_sandbag_straight:[1.6, 0.8, 0.6],
  cover_sandbag_bend:[1.6, 0.8, 0.6],
  lamp_wall_amber_on:[0.3, 0.4, 0.3],
  lamp_wall_amber_broken:[0.3, 0.4, 0.3],
  crt_monitor_wall_on:[0.6, 0.5, 0.3],
  crt_monitor_wall_off:[0.6, 0.5, 0.3],
  pipe_run_2m_straight:[2, 0.3, 0.3],
  pipe_run_2m_bend:[2, 0.3, 0.3],
  pipe_run_2m_valve:[2, 0.3, 0.3],
  cable_run_2m_straight:[2, 0.08, 0.4],
  cable_run_2m_corner:[2, 0.08, 0.4],
  cable_tray_wall:[2, 0.2, 0.4],
  locker_row_closed:[1.5, 2, 0.5],
  locker_row_open:[1.5, 2, 0.5],
  desk_metal_a:[1.4, 0.8, 0.7],
  desk_metal_with_radio:[1.4, 0.8, 0.7],
  shelf_supply_full:[1.8, 2, 0.5],
  shelf_supply_empty:[1.8, 2, 0.5],
  generator_on:[1.6, 1.3, 0.9],
  generator_off:[1.6, 1.3, 0.9],
  radar_console:[2.4, 1.2, 0.8],
  barrel_steel_upright:[0.6, 0.9, 0.6],
  barrel_steel_tipped:[0.6, 0.9, 0.6],
  debris_pile_a:[1.2, 0.5, 1.2],
  debris_pile_b:[1.2, 0.5, 1.2],
  alarm_lamp_coral_on:[0.25, 0.3, 0.25],
  alarm_lamp_coral_off:[0.25, 0.3, 0.25],
  sign_stencil_1:[0.8, 0.4, 0.02],
  sign_stencil_2:[0.8, 0.4, 0.02],
  sign_stencil_3:[0.8, 0.4, 0.02],
  sign_stencil_4:[0.8, 0.4, 0.02],
  sign_stencil_5:[0.8, 0.4, 0.02],
  sign_stencil_6:[0.8, 0.4, 0.02],
  sign_stencil_7:[0.8, 0.4, 0.02],
  sign_stencil_8:[0.8, 0.4, 0.02],
  sign_stencil_9:[0.8, 0.4, 0.02],
  sign_stencil_a:[0.8, 0.4, 0.02],
  sign_stencil_b:[0.8, 0.4, 0.02],
  sign_stencil_c:[0.8, 0.4, 0.02],
  sign_stencil_arrow:[0.8, 0.4, 0.02],
  vent_wall:[0.8, 0.6, 0.1],
  fan_wall:[0.6, 0.6, 0.3],
  bunk_bed:[2, 1.6, 0.9],
  map_table:[1.6, 0.9, 1],
  moss_patch:[1, 0.02, 1],
  water_puddle:[1.5, 0.01, 1],
  decal_floor_marking_lane:[2, 0.01, 0.35],
  decal_hazard_stripes:[1, 0.01, 1],
  decal_crack_a:[1, 0.01, 1],
  decal_crack_b:[1, 0.01, 1],
  decal_oil_stain:[1, 0.01, 1],
  decal_cable_scorch:[1, 0.01, 1],
  decal_arrow_exit:[0.8, 0.01, 0.5],
  decal_bit_smile_graffiti:[0.8, 0.01, 0.6]
};
export const BUNKER_KINDS=Object.keys(BUNKER_DIMS);
export const bunkerLoad={failed:[],retried:0,ms:0};
let cache=null;
// Painted floor/wall textures (art direction v1). null = flat-colour fallback (tests, load failure).
let surfaces=null,surfaceBase=null;
// ?bunker=fortet: blasted-rock outer walls, wet floor, amber lamps (concept koncept-fortet-paintover-v2).
const THEME=typeof location!=='undefined'?bunkerTheme(location.search):null;
export function bunkerThemeActive(){return surfaces?THEME:null;}
export function bunkerSurfaces(){return surfaces;}
export function loadBunkerAssets(base,opts={}){
  if(cache)return cache;
  const oldLook=typeof location!=='undefined'&&new URLSearchParams(location.search).get('bunkerLook')==='old';
  if(!oldLook)try{surfaceBase=new URL('../surfaces/',base);surfaces=loadSurfaceTextures(surfaceBase,'signal',{anisotropy:opts.anisotropy??4});}catch(e){console.warn('[bunker] painted surfaces unavailable',e);surfaces=null;}
  const items=BUNKER_KINDS.map(k=>({key:k,url:`${k}.glb?v=2.28.112`,dims:BUNKER_DIMS[k]}));
  if(typeof window!=='undefined')window.__bunkerLoad=bunkerLoad;
  cache=loadKit(base,items,{report:bunkerLoad,...opts}).then(a=>{if(bunkerLoad.failed.length>items.length/2)return null;
    // the kit's emissive atlas is authored at full strength: tame it so cable/CRT accents don't wash out at night;
    // objectives (active node, open extract, lamps on) keep a stronger glow so the brightest region = next goal
    const HOT=/^(node_terminal_active|extract_hatch_open|lamp_wall_amber_on|alarm_lamp_coral_on|shock_pad_on|loot_crate_)/;
    let atlas=null,emissiveAtlas=null;
    const retired=new Set();
    for(const k in a)for(const p of a[k]){if(p.standIn||!p.material.emissiveMap)continue;
      const m=p.material.userData.tuned?p.material:(p.material=p.material.clone());m.userData.shared=m.userData.tuned=true;
      m.emissiveIntensity=k==='lamp_wall_amber_on'?.425:HOT.test(k)?.85:.18;
      m.metalness=k.startsWith('floor_')||k.startsWith('wall_')?0:.12;
      m.roughness=k.startsWith('floor_')?.96:k.startsWith('wall_')?.92:.74;
      // Every module uses the same two atlas images. Keep just two GPU textures
      // instead of uploading another pair for each individual GLB loader result.
      atlas??=m.map;emissiveAtlas??=m.emissiveMap;
      if(m.map!==atlas){retired.add(m.map);m.map=atlas;}
      if(m.emissiveMap!==emissiveAtlas){retired.add(m.emissiveMap);m.emissiveMap=emissiveAtlas;}
    }
    for(const texture of retired)texture?.dispose();
    // Authoring bounds include projecting trim. Make structural modules share exact
    // pivots and dimensions before tiling; prop meshes retain their authored form.
    for(const k in a)if(k.startsWith('floor_')||k.startsWith('wall_'))a[k]=fitStructure(a[k],BUNKER_DIMS[k]);
    if(surfaces)gradeKit(a);
    return a;});
  return cache;
}
// Art direction v1: the kit atlas is cool blue; next to the painted warm concrete it reads as a different
// game. Environment props (not objectives, loot, lamps or BIT-teal accents) get a desaturated warm grade
// so they sit in the concept's grey-green/olive palette. Shader-only, the atlas file is untouched.
const GRADE_SKIP=/^(node_terminal_|extract_hatch_|loot_crate_|lamp_wall_|alarm_lamp_|shock_pad_|crt_monitor_wall_on|decal_|sign_stencil|moss_patch|water_puddle|blast_door_)/;
export const KIT_GRADE={saturation:.32,tint:[.94,.98,1.02],gain:.9};
function gradeKit(a){const graded=new Map();
  const grade=src=>{if(graded.has(src))return graded.get(src);const m=src.clone();m.userData.shared=true;
    const {saturation,tint,gain}=KIT_GRADE;
    m.onBeforeCompile=shader=>{shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
      {float l=dot(diffuseColor.rgb,vec3(.299,.587,.114));diffuseColor.rgb=mix(vec3(l),diffuseColor.rgb,${saturation.toFixed(2)})*vec3(${tint.map(v=>v.toFixed(2)).join(',')})*${gain.toFixed(2)};}`);};
    m.customProgramCacheKey=()=>'prb-kit-grade';graded.set(src,m);return m;};
  for(const k in a){if(GRADE_SKIP.test(k)||k.startsWith('wall_')||(k.startsWith('floor_')&&k!=='floor_grate_2m'))continue;
    a[k]=a[k].map(p=>p.standIn||!p.material?p:{...p,material:grade(p.material)});}}
// Zone colour by room (seeded): light pools, lamp colour and a faint room wash. Hues are kept away from
// the gameplay colours (loot amber #ff9d4d, enemy coral, BIT teal #75CFCC).
export const ZONES=[{id:'signal',color:'#b2dcc0'},{id:'generator',color:'#ead2ae'},{id:'flooded',color:'#a9c8ea'}];
export function roomZones(level){const rng=rngFrom(`${level.seed}:zones`),start=Math.floor(rng()*ZONES.length);
  return (level.rooms??[]).map((r,i)=>ZONES[(start+i)%ZONES.length]);}
function zoneAt(level,zones,x,z){let best=0,bd=Infinity;(level.rooms??[]).forEach((r,i)=>{const d=Math.max(0,Math.abs(x-r.x)-r.w/2)+Math.max(0,Math.abs(z-r.z)-r.d/2);if(d<bd){bd=d;best=i;}});return zones[best]??ZONES[0];}
export const COVER_KINDS=['cover_sandbag_straight','cover_low_barrier_a','cover_low_barrier_broken','pillar_square_cracked'];
export const PROP_KINDS_BUNKER=['locker_row_closed','locker_row_open','desk_metal_a','desk_metal_with_radio','shelf_supply_full','shelf_supply_empty','generator_on','radar_console','barrel_steel_upright','barrel_steel_tipped','debris_pile_a','debris_pile_b','map_table','bunk_bed'];
// Painted look (Robert, 8 Dec 2026): the teal consoles/desks/shelves/radar and grey barriers are out;
// only kit props that sit in the concept's palette stay. Cover comes from the painted cabinet/crate set.
export const PROP_KINDS_PAINTED=['desk_metal_a','locker_row_closed','shelf_supply_full','locker_row_open','barrel_steel_upright','debris_pile_a','debris_pile_b'];
const FLOOR_DECALS=['decal_crack_a','decal_crack_b','decal_oil_stain','decal_cable_scorch','decal_floor_marking_lane','moss_patch','water_puddle'];
// one Group of plain meshes for stateful objects (nodes, pads, exit, loot): few per level, so no instancing
export function kitGroup(parts,{sx=1,sy=1,sz=1}={}){const g=new THREE.Group();
  for(const p of parts??[]){const m=new THREE.Mesh(p.geometry,p.material);m.matrixAutoUpdate=false;m.matrix.copy(p.matrix);m.castShadow=true;m.receiveShadow=true;g.add(m);}
  g.scale.set(sx,sy,sz);return g;}
// Kit props are bigger than the old procedural props: place each by its rotated footprint so it never
// intersects walls, cover, objectives or another prop (overlapping coplanar faces = z-fighting).
export function footprint(kind,x,z,ry=0){const [w,,d]=BUNKER_DIMS[kind],q=Math.round(ry/(Math.PI/2))%2!==0;return {x,z,w:q?d:w,d:q?w:d};}
const overlap=(a,b,m=0)=>Math.abs(a.x-b.x)<(a.w+b.w)/2+m&&Math.abs(a.z-b.z)<(a.d+b.d)/2+m;
export const TALL_PROP=1.2;
// nearest tall-enough wall face within 1 m of a spot, prop on the camera side of it
function wallBehind(walls,x,z){let best=null,bd=1;for(const w of walls){const along=w.w>=w.d,L=along?w.w:w.d;if(L<2.2||w.h<1.1)continue;
  if(along&&z<w.z)continue; // never in front of a wall seen from the camera (+z): it would hide the player
  const inSpan=along?Math.abs(x-w.x)<w.w/2-.9:Math.abs(z-w.z)<w.d/2-.9,dist=along?Math.abs(z-w.z)-w.d/2:Math.abs(x-w.x)-w.w/2;
  if(inSpan&&dist>=0&&dist<bd){bd=dist;best=w;}}return best;}
function hugWall(kind,w,x,z){const along=w.w>=w.d,[,,d]=BUNKER_DIMS[kind];
  if(along){const s=Math.sign(z-w.z)||1;return {x,z:w.z+s*(w.d/2+d/2+.04),ry:s>0?Math.PI:0};}
  const s=Math.sign(x-w.x)||1;return {x:w.x+s*(w.w/2+d/2+.04),z,ry:s>0?-Math.PI/2:Math.PI/2};}
export function planKitProps(level,spots,rng){
  const solids=[...level.walls,...level.boxes,...(level.shelves??[]).map(s=>s.footprint)],placed=[];
  const keep=[...level.nodes.map(n=>[n.x,n.z,1.9]),...level.lootBoxes.map(l=>[l.x,l.z,1.1]),[level.exit.x,level.exit.z,2],[level.start.x,level.start.z,1.6],...(level.hazards??[]).map(h=>[h.x,h.z,Math.max(h.w,h.d)/2+.3])];
  const near=(f,[x,z,r])=>Math.hypot(Math.max(0,Math.abs(x-f.x)-f.w/2),Math.max(0,Math.abs(z-f.z)-f.d/2))<r;
  const corridors=level.floors.filter(f=>Math.min(f.w,f.d)<4.5);
  const KINDS=surfaces?PROP_KINDS_PAINTED:PROP_KINDS_BUNKER;
  for(const spot of spots){const ry0=Math.floor(rng()*4)*Math.PI/2,start=Math.floor(rng()*KINDS.length);
    if(corridors.some(c=>Math.abs(spot.x-c.x)<c.w/2+.3&&Math.abs(spot.z-c.z)<c.d/2+.3))continue; // corridors/doorways stay clear
    for(let i=0;i<KINDS.length;i++){const kind=KINDS[(start+i)%KINDS.length];let x=spot.x,z=spot.z,ry=ry0;
      // tall pieces (lockers, shelves, generator) read as walls: only with their back flat against a real wall
      if(BUNKER_DIMS[kind][1]>TALL_PROP){const w=wallBehind(level.walls,x,z);if(!w)continue;({x,z,ry}=hugWall(kind,w,x,z));}
      const f=footprint(kind,x,z,ry);
      if(solids.some(b=>overlap(f,b,.03))||placed.some(p=>overlap(f,p.f,.12))||keep.some(k=>near(f,k)))continue;
      placed.push({kind,x,z,ry,f});break;}}
  return placed;}
// Exact wall spans; the render shell removes shared faces at junctions.
export function planWalls(level,rng=()=>0){const out=[];
  level.walls.forEach((b,wi)=>{const along=b.w>=b.d,L=along?b.w:b.d,n=Math.max(1,Math.round(L/2)),seg=L/n;
    for(let i=0;i<n;i++){const r=rng(),o=-L/2+seg*(i+.5),x=b.x+(along?o:0),z=b.z+(along?0:o);
      out.push({kind:r<.7?'wall_straight_2m_a':r<.9?'wall_straight_2m_b':'wall_straight_2m_damaged',wall:wi,x,z,y:b.y??0,ry:along?0:Math.PI/2,sx:seg/2,sy:b.h/2.6,sz:(along?b.d:b.w)/.3,
        rect:{x,z,w:along?seg:b.w,d:along?b.d:seg,h:b.h}});}});
  return out;}
// A shared world grid, clipped to the UNION of all room/corridor rectangles.
// No per-room tile origins, overlapping floors or 90-degree swaps on edge tiles.
export function planFloorTiles(floors){
  if(!floors.length)return [];
  const heights=[...new Set(floors.map(f=>f.y??0))];
  if(heights.length>1)return heights.flatMap(y=>planFloorTiles(floors.filter(f=>(f.y??0)===y)));
  const x0=Math.floor(Math.min(...floors.map(f=>f.x-f.w/2))/2)*2,
    x1=Math.max(...floors.map(f=>f.x+f.w/2)),
    z0=Math.floor(Math.min(...floors.map(f=>f.z-f.d/2))/2)*2,
    z1=Math.max(...floors.map(f=>f.z+f.d/2)),out=[];
  for(let x=x0;x<x1;x+=2)for(let z=z0;z<z1;z+=2){
    const hits=floors.filter(f=>f.x+f.w/2>x&&f.x-f.w/2<x+2&&f.z+f.d/2>z&&f.z-f.d/2<z+2);
    if(!hits.length)continue;
    const axis=(key,size,lo)=>[...new Set([lo,lo+2,...hits.flatMap(f=>[Math.max(lo,f[key]-f[size]/2),Math.min(lo+2,f[key]+f[size]/2)])])].sort((a,b)=>a-b);
    const xs=axis('x','w',x),zs=axis('z','d',z);
    for(let i=1;i<xs.length;i++)for(let j=1;j<zs.length;j++){
      const w=xs[i]-xs[i-1],d=zs[j]-zs[j-1],cx=(xs[i]+xs[i-1])/2,cz=(zs[j]+zs[j-1])/2;
      if(w<1e-6||d<1e-6)continue;
      const owner=hits.find(f=>Math.abs(cx-f.x)<f.w/2&&Math.abs(cz-f.z)<f.d/2);
      if(owner)out.push({x:cx,z:cz,w,d,y:owner.y??0,corridor:Math.min(owner.w,owner.d)<4.5});
    }
  }
  return out;
}
// y layering (metres) so nothing shares a plane: base plane top -0.10 < floor tiles (top 0, +4 mm per overlapping
// floor) < decals (+8 mm, polygonOffset) < shock-pad plates (top +15 mm) < pad telegraph planes (+30 mm)
export const LAYER={floorStep:.004,decal:.008,padTop:.015};
const fit=(kind,w,h,d)=>{const [dw,dh,dd]=BUNKER_DIMS[kind];return {sx:w/dw,sy:h/dh,sz:d/dd};};
export function buildBunker(level,group,assets,Q){
  const low=!Q.shadows,rng=rngFrom(`${level.seed}:bunker`),by=new Map();
  const add=(k,t)=>{if(!assets[k])return;if(!by.has(k))by.set(k,[]);by.get(k).push(t);};
  const floorTiles=planFloorTiles(level.floors);
  const S=surfaces,painted=[];
  for(const f of floorTiles){const r=rng(),k=f.corridor?'floor_grate_2m':r<.7?'floor_concrete_2m_a':r<.9?'floor_concrete_2m_b':'floor_concrete_2m_c';
    if(S){painted.push(f);continue;} // painted look: corridors use the same painted floor as rooms
    add(k,{x:f.x,z:f.z,y:f.y-.05,sx:f.w/2,sz:f.d/2});}
  const F=S&&THEME==='fortet';
  if(painted.length){const fm=floorMesh(painted,S);if(F){fm.material.roughness=FORTET.floorRoughness;fm.material.color.set(FORTET.floorTint);}group.add(fm);}
  // walls: 2 m segments along the long axis, scaled to level height/thickness
  // Preserve the seeded cover/decal choices when replacing the wall renderer.
  planWalls(level,rng);
  // level.wallDecor (Depth link jambs) are render-only: the same notch that keeps the collider
  // open for a snag-free capsule (v2.28.66) otherwise reads as a missing wall corner (v2.28.75).
  // renderWalls() closes the Depth doorway stub and clips mismatched-height L/T overlaps
  // (PRB-11) -- render-only, collision (level.walls) never changes.
  const shellWalls=S?raiseBackWalls(level,renderWalls(level)):null;
  if(F){const rock=rockMesh(shellWalls,level.floors,surfaceBase,{anisotropy:low?1:4});rock.castShadow=!low;group.add(rock);}
  const wallShell=S?wallShellMesh(F?clipToPlinth(shellWalls,level.floors):shellWalls,S):shellMesh(wallSolids(renderWalls(level)),['#303c50','#354858','#69718a','#39545d']);
  wallShell.name='bunker-wall-shell';wallShell.castShadow=!low;group.add(wallShell);
  // cover: kit piece fitted to the collision footprint so what you see is what blocks
  level.boxes.forEach(b=>{const k=COVER_KINDS[Math.floor(rng()*COVER_KINDS.length)];if(!S)add(k,{x:b.x,z:b.z,ry:0,...fit(k,b.w,b.h,b.d)});});
  if(S&&level.boxes.length){const cover=coverMesh(level.boxes,S,rngFrom(`${level.seed}:cover`));cover.castShadow=!low;group.add(cover);}
  // wall dressing: amber lamps / CRTs / pipes on the room-facing side of long walls (thinned on low)
  const zones=roomZones(level);
  const dressing=S?['pipe_run_2m_straight','pipe_run_2m_valve','pipe_run_2m_straight']:['vent_wall','pipe_run_2m_straight','cable_tray_wall'],anchors=[];
  // Wall lamps require at least 1.5 m of wall height. Lower cutaway walls
  // may carry non-luminous service dressing, never lamps or their light pools.
  level.walls.forEach((b,i)=>{const along=b.w>=b.d,L=along?b.w:b.d;if(L<4||b.h<.8)return;
    if(F&&isRockWall(b,level.floors))return; // rock walls get their own lamps below; pipes would float
    const k=b.h>=1.5?'lamp_wall_amber_on':dressing[i%dressing.length],off=(along?b.d:b.w)/2+.03;
    const inside=sign=>level.floors.some(f=>Math.abs(b.x+(along?0:sign*(off+.5))-f.x)<f.w/2&&Math.abs(b.z+(along?sign*(off+.5):0)-f.z)<f.d/2);
    const s=inside(1)?1:inside(-1)?-1:0;if(!s)return;
    const t={x:b.x+(along?0:s*off),z:b.z+(along?s*off:0),y:Math.max(.18,b.h-.48),ry:along?(s>0?Math.PI:0):(s>0?-Math.PI/2:Math.PI/2)};
    add(k,t);if(k==='lamp_wall_amber_on'){const lx=t.x+(along?0:s*.65),lz=t.z+(along?s*.65:0);anchors.push({...t,lightX:lx,lightZ:lz,color:S?zoneAt(level,zones,lx,lz).color:'#FF9D4D'});}});
  if(F)for(const t of rockLamps(level.walls,level.floors)){add('lamp_wall_amber_on',t);anchors.push({...t,color:FORTET.lamp});}
  // A single exposed foundation boundary replaces overlapping per-room slabs.
  const foundation=shellMesh(level.floors.map(f=>({x:f.x,z:f.z,y:(f.y??0)-.4005,w:f.w+1.2,d:f.d+1.2,h:.699})),[S?'#141619':'#20283f']);
  foundation.name='bunker-foundation-shell';group.add(foundation);
  const contacts=level.boxes.map(b=>({x:b.x,z:b.z,y:.003,sx:b.w+.45,sz:b.d+.45}));
  // painted look: soft dark falloff along every wall base so room edges and corners sink into shadow
  // (the concept's near-black corners) -- same shared falloff quad, one instanced draw
  if(S)for(const b of level.walls){const along=b.w>=b.d,L=along?b.w:b.d,n=Math.max(1,Math.round(L/1.6));
    for(let i=0;i<n;i++){const o=-L/2+L*(i+.5)/n;contacts.push({x:b.x+(along?o:0),z:b.z+(along?0:o),y:.0025,sx:along?L/n*1.6:(b.w+2.6),sz:along?(b.d+2.6):L/n*1.6});}}
  if(contacts.length)instance(group,groundPatchParts({color:S?'#050505':'#141a30',opacity:S?(F?(low?.24:.2):(low?.5:.42)):(low?.32:.22)}),contacts);
  const pools=anchors.map(a=>({x:a.lightX,z:a.lightZ,y:.004,sx:4.8,sz:4.8}));
  if(!S&&pools.length)instance(group,groundPatchParts({color:'#ff9d4d',opacity:low?.13:.09,additive:true}),pools);
  if(S){// zone light: pools under lamps plus a faint wash over each room, grouped per zone colour
    for(const zn of ZONES){const list=anchors.filter(a=>a.color===zn.color).map(a=>({x:a.lightX,z:a.lightZ,y:.004,sx:6,sz:6}));
      const wash=(level.rooms??[]).filter((r,i)=>zones[i]===zn).map(r=>({x:r.x,z:r.z,y:.0035,sx:r.w*1.35,sz:r.d*1.35}));
      if(list.length)instance(group,groundPatchParts({color:zn.color,opacity:low?.26:.2,additive:true}),list);
      if(wash.length&&!F)instance(group,groundPatchParts({color:zn.color,opacity:low?.34:.3,additive:true}),wash);}}
  // Fortet: one cool slate-green wash per room instead of the zone colours (it is what lifts the painted floor)
  if(F&&level.rooms?.length)instance(group,groundPatchParts({color:FORTET.wash,opacity:low?.3:.26,additive:true}),level.rooms.map(r=>({x:r.x,z:r.z,y:.0035,sx:r.w*1.35,sz:r.d*1.35})));
  if(F){const amber=anchors.filter(a=>a.color===FORTET.lamp).map(a=>({x:a.lightX,z:a.lightZ,y:.004,sx:4.2,sz:4.2}));
    if(amber.length)instance(group,groundPatchParts({color:FORTET.lamp,opacity:low?.16:.12,additive:true}),amber);}
  // floor decals (no collision); hazard stripes framing shock pads, a subtle cyan arrow at the exit
  const nDec=Math.round(level.floors.reduce((a,f)=>a+f.w*f.d,0)/(low?60:30));
  for(let i=0;i<nDec;i++){const f=level.floors[Math.floor(rng()*level.floors.length)];if(S){rng();rng();rng();rng();continue;}add(FLOOR_DECALS[Math.floor(rng()*FLOOR_DECALS.length)],{x:f.x+(rng()-.5)*(f.w-1.5),z:f.z+(rng()-.5)*(f.d-1.5),y:LAYER.decal+(i%4)*.001,ry:rng()*Math.PI*2});}
  for(const h of level.hazards??[])add('decal_hazard_stripes',{x:h.x,z:h.z,y:LAYER.decal,...fit('decal_hazard_stripes',h.w+.5,.01,h.d+.5)});
  if(S)group.add(decalMesh(planPaintedDecals(F?{...level,walls:level.walls.filter(w=>!isRockWall(w,level.floors))}:level,rngFrom(`${level.seed}:decals`),low,{calm:F}),S));
  if(F)group.add(edgeLineMesh(level.walls,level.floors));
  const CAST=k=>!k.startsWith('decal')&&!k.startsWith('floor')&&k!=='moss_patch'&&k!=='water_puddle';
  for(const [k,list] of by){const decal=!CAST(k);
    for(const im of instance(group,assets[k],list,{cast:!low&&!decal,receive:true}))if(decal&&!k.startsWith('floor')){
      // decals: pulled toward the camera in depth instead of relying on a few mm of height
      const m=im.material.clone();m.polygonOffset=true;m.polygonOffsetFactor=-2;m.polygonOffsetUnits=-4;m.depthWrite=false;m.userData.shared=true;im.material=m;im.renderOrder=1;}}
  // warm/cyan practical lights at the lamp anchors (q=low: none, like the prop lights).
  // Depth Raid is three stitched areas; a global cap of Q.lights left later wings dark
  // (Robert 22 Nov 2026, area 3). Light every depth area with one lamp — the same
  // intensity and range as Node Raid — so area 3 stays readable without washing
  // the character or the floor (Robert 22 Nov 2026: "rimlight starkt?").
  const picked=[];
  if(level.depth){
    for(const area of [1,2,3]){
      const rooms=(level.rooms??[]).filter(r=>r.depthArea===area);
      const inArea=a=>rooms.some(r=>Math.abs(a.lightX-r.x)<=r.w/2+1&&Math.abs(a.lightZ-r.z)<=r.d/2+1);
      const list=anchors.filter(inArea).sort((a,b)=>a.z-b.z);
      if(list.length)picked.push(list[0]);
      else if(rooms[0])picked.push({lightX:rooms[0].x,lightZ:rooms[0].z,y:1.5,color:'#FF9D4D'});
    }
  }else{
    picked.push(...[...anchors].sort((a,b)=>a.z-b.z).slice(0,Q.lights));
  }
  for(const a of picked){const l=new THREE.PointLight(a.color,5,7,1.8);l.position.set(a.lightX,a.y+.3,a.lightZ);group.add(l);}
  return {instancedKinds:[...by.keys()],anchors,floorTiles};
}

// Painted decals: stencils/rust on the room-facing wall faces the camera can see (+z, +-x), and a
// scatter of floor grime. Render-only; positions are seeded from the level seed.
export function planPaintedDecals(level,rng,low=false,{calm=false}={}){const out=[];
  const inside=(x,z)=>level.floors.some(f=>Math.abs(x-f.x)<f.w/2&&Math.abs(z-f.z)<f.d/2);
  for(const b of level.walls){const along=b.w>=b.d,L=along?b.w:b.d;if(L<1.4||b.h<.6)continue;
    for(const s of [1,-1]){const off=(along?b.d:b.w)/2+.012,face=along?(s>0?'+z':null):(s>0?'+x':'-x');if(!face)continue;
      const px=b.x+(along?0:s*(off+.4)),pz=b.z+(along?s*(off+.4):0);if(!inside(px,pz))continue;
      const n=Math.max(1,Math.round(L/2.2));
      for(let i=0;i<n;i++){const r=rng(),o=(-L/2+L*(i+.5)/n)+(rng()-.5)*.6,size=Math.min(1.25,b.h*1.05);
        const x=b.x+(along?o:s*off),z=b.z+(along?s*off:o);
        if(r<.42)out.push({x,z,y:(b.y??0)+b.h*.66,size,cell:DECAL.stencils[Math.floor(rng()*DECAL.stencils.length)],face});
        else if(r<.78)out.push({x,z,y:(b.y??0)+b.h-size*.5,size,cell:DECAL.rust,face});
        }}}
  // calm (Fortet, Robert 9 Dec: too busy): a third as many floor decals, puddles and cracks only
  const area=level.floors.reduce((a,f)=>a+f.w*f.d,0),n=Math.round(area/(calm?(low?60:30):(low?12:6)));
  const CALM_FLOOR=[DECAL.floor[3]]; // cracks only: puddles read as black holes on the lit floor
  for(let i=0;i<n;i++){const f=level.floors[Math.floor(rng()*level.floors.length)],size=1.3+rng()*1.4;
    out.push({x:f.x+(rng()-.5)*(f.w-1),z:f.z+(rng()-.5)*(f.d-1),y:LAYER.decal+(i%4)*.0007,size,rot:rng()*Math.PI*2,face:'up',cell:calm?CALM_FLOOR[Math.floor(rng()*CALM_FLOOR.length)]:DECAL.floor[Math.floor(rng()*DECAL.floor.length)]});}
  return out;}

// Painted look (Robert, 9 Dec 2026): the far (north, -z) wall of a room is drawn taller so rooms read as
// solid halls instead of low trays. Render-only. Only walls with no floor behind them are raised, so a
// raised wall can never hide a room or corridor the camera needs to see when the player is beyond it.
export const BACK_WALL_H=2.1;
export function raiseBackWalls(level,walls){
  const onFloor=(x,z)=>level.floors.some(f=>Math.abs(x-f.x)<f.w/2&&Math.abs(z-f.z)<f.d/2);
  const inRoom=(x,z)=>(level.rooms??[]).some(r=>Math.abs(x-r.x)<r.w/2-.2&&Math.abs(z-r.z)<r.d/2);
  // rooms only: raising corridor walls turned corridors into trenches with stepped corners
  return walls.map(w=>{if(w.w<w.d||w.w<2.5||w.h>=BACK_WALL_H)return w;
    const t=w.d/2+1.2,front=inRoom(w.x,w.z+t),behind=onFloor(w.x,w.z-t)||onFloor(w.x-w.w*.35,w.z-t)||onFloor(w.x+w.w*.35,w.z-t);
    return front&&!behind?{...w,h:BACK_WALL_H}:w;});
}
