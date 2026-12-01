// PRB-11 (Robert's playtest, Depth Raid bunker rooms): L-corners and T-junctions in the render
// wall shell overlapped with mismatched heights (stepped caps, seams, z-fighting) and doorway
// jambs had a short, disconnected stub where the corridor's own side wall occupies the outer band
// of a LINK_WIDTH mouth that the room's flank never reaches (the visually intended opening is the
// narrower DEPTH_CLEAR_WIDTH). render-walls.js's renderWalls() fixes both, render-only -- level.walls
// (collision) is never touched. This test re-derives every probe from room geometry and the
// RULES/LINK_WIDTH/DEPTH_CLEAR_WIDTH constants directly, never from renderWalls() itself, so it
// would catch a regression in either half of the fix.
import test from 'node:test';
import assert from 'node:assert/strict';
import {generateDepthLevel,LINK_WIDTH,DEPTH_CLEAR_WIDTH} from '../depth-raid.js';
import {RULES} from '../levels.js';
import {renderWalls} from '../render-walls.js';
import {shellFaces,wallSolids} from '../structure-shell.js';

const WALL_T=RULES.wallThickness;
const SEAM_SEEDS=['probe-seed','alpha','bravo','charlie','delta','echo','foxtrot','golf','layout',
  'gear-on-pad','clear-prompts','go-deeper-walk','push-without-clear','seed0','seed7','seed19','repro-depth'];
const SEEDS=[...new Set([...SEAM_SEEDS,'layout','depth-default','zfight-scan-1'])];
const SHELL_SEEDS=['zfight-scan-1','834f4b0a-meta','art'];

function roomDoorDirs(room){
  const seen=new Set(),out=[];
  for(const d of room.doors??[]){
    if(!d||typeof d.x!=='number'||Math.abs(d.x)+Math.abs(d.z??0)>1.01||'w' in d||'id' in d)continue;
    const key=`${d.x},${d.z}`;if(seen.has(key))continue;seen.add(key);out.push(d);
  }
  return out;
}
function footprint(b){return [b.x-b.w/2,b.x+b.w/2,b.z-b.d/2,b.z+b.d/2];}
function overlapArea(a,b){
  const ox=Math.min(a.x+a.w/2,b.x+b.w/2)-Math.max(a.x-a.w/2,b.x-b.w/2);
  const oz=Math.min(a.z+a.d/2,b.z+b.d/2)-Math.max(a.z-a.d/2,b.z-b.d/2);
  return ox>0&&oz>0?ox*oz:0;
}
// Exact leftover area of `rect` after subtracting every box that overlaps it (plain rectangle
// subtraction, not the production clip pass) -- used to measure a real coverage gap.
function subtractRect(r,c){
  const a=Math.max(r[0],c[0]),b=Math.min(r[1],c[1]),d=Math.max(r[2],c[2]),e=Math.min(r[3],c[3]);
  if(b-a<=1e-6||e-d<=1e-6)return [r];
  return [[r[0],a,r[2],r[3]],[b,r[1],r[2],r[3]],[a,b,r[2],d],[a,b,e,r[3]]].filter(q=>q[1]-q[0]>1e-6&&q[3]-q[2]>1e-6);
}
function gapArea(rect,boxes){
  let pieces=[footprint(rect)];
  for(const b of boxes){
    if(!pieces.length)break;
    pieces=pieces.flatMap(r=>subtractRect(r,footprint(b)));
  }
  return pieces.reduce((s,r)=>s+(r[1]-r[0])*(r[3]-r[2]),0);
}

test('renderWalls(level): no two different-height boxes keep a plan overlap after the clip pass',()=>{
  const failures=[];
  for(const seed of SEEDS){
    const rw=renderWalls(generateDepthLevel(seed));
    for(let i=0;i<rw.length;i++)for(let j=i+1;j<rw.length;j++){
      if(Math.abs(rw[i].h-rw[j].h)<1e-6)continue;
      const a=overlapArea(rw[i],rw[j]);
      if(a>0.002)failures.push(`${seed}: h${rw[i].h}@(${rw[i].x},${rw[i].z}) w${rw[i].w}x${rw[i].d} overlaps h${rw[j].h}@(${rw[j].x},${rw[j].z}) w${rw[j].w}x${rw[j].d} by ${a.toFixed(4)}m²`);
    }
  }
  assert.equal(failures.length,0,failures.slice(0,10).join('\n'));
});

// The outer WALL_T-wide band of a LINK_WIDTH doorway mouth (between the DEPTH_CLEAR_WIDTH clear
// jamb and the full mouth) is where the room's own flank stops short and the corridor's side wall
// alone used to leave a gap -- probe is built only from room/dir/RULES/LINK_WIDTH/DEPTH_CLEAR_WIDTH,
// never from renderWalls() or the production jamb helper.
function jambBand(room,dir,sign){
  const isX=dir.x!==0;
  const edge={x:room.x+dir.x*(room.w/2-WALL_T/2),z:room.z+dir.z*(room.d/2-WALL_T/2)};
  const lateral=(DEPTH_CLEAR_WIDTH+LINK_WIDTH)/4,width=(LINK_WIDTH-DEPTH_CLEAR_WIDTH)/2;
  return {
    x:isX?edge.x:edge.x+sign*lateral,
    z:isX?edge.z+sign*lateral:edge.z,
    w:isX?WALL_T:width,
    d:isX?width:WALL_T,
  };
}
test('renderWalls(level): every Depth doorway jamb band is fully closed, no stub-sized gap',()=>{
  const failures=[];
  for(const seed of SEEDS){
    const level=generateDepthLevel(seed);
    const rw=renderWalls(level);
    for(const room of level.rooms??[]){
      for(const dir of roomDoorDirs(room)){
        for(const sign of [-1,1]){
          const rect=jambBand(room,dir,sign);
          const gap=gapArea(rect,rw);
          if(gap>0.002)failures.push(`${seed} room(${room.x},${room.z}) dir(${dir.x},${dir.z}) side ${sign}: ${gap.toFixed(4)}m² uncovered`);
        }
      }
    }
  }
  assert.equal(failures.length,0,failures.slice(0,10).join('\n'));
});

// Same flush/coverage expectations as wall-corner-seam.test.mjs, re-run against the actual render
// list the bunker wall shell now consumes (renderWalls output), not the raw collision+decor lists.
function covered(walls,x,z){
  return walls.some(w=>Math.abs(x-w.x)<w.w/2+1e-6&&Math.abs(z-w.z)<w.d/2+1e-6);
}
function firstCoverageDistance(walls,edge,dir,lateralOffset){
  const perp={x:-dir.z,z:dir.x};
  for(let t=0;t<=2.5;t+=0.005){
    const x=edge.x+dir.x*t+perp.x*lateralOffset,z=edge.z+dir.z*t+perp.z*lateralOffset;
    if(covered(walls,x,z))return t;
  }
  return Infinity;
}
test('renderWalls(level): Depth doorway jambs stay flush (<=3cm) after the clip+join pass',()=>{
  const failures=[];
  for(const seed of SEAM_SEEDS){
    const level=generateDepthLevel(seed);
    const rw=renderWalls(level);
    for(const room of level.rooms??[]){
      for(const dir of roomDoorDirs(room)){
        const edge={x:room.x+dir.x*room.w/2,z:room.z+dir.z*room.d/2};
        const lateral=LINK_WIDTH/2-WALL_T/2;
        for(const sign of [-1,1]){
          const gap=firstCoverageDistance(rw,edge,dir,sign*lateral);
          if(gap===Infinity)continue;
          if(gap>0.03)failures.push(`${seed} room(${room.x},${room.z}) dir(${dir.x},${dir.z}) side ${sign}: gap ${gap.toFixed(3)}m`);
        }
      }
    }
  }
  assert.equal(failures.length,0,failures.slice(0,10).join('\n'));
});

test('renderWalls(level): wallSolids has no coplanar duplicate / interior faces',()=>{
  const area=f=>(f.rect[1]-f.rect[0])*(f.rect[3]-f.rect[2]);
  const inside=(p,b)=>Math.abs(p[0]-b.x)<b.w/2-1e-8&&Math.abs(p[1]-b.y)<b.h/2-1e-8&&Math.abs(p[2]-b.z)<b.d/2-1e-8;
  for(const seed of SHELL_SEEDS){
    const level=generateDepthLevel(seed);
    const boxes=wallSolids(renderWalls(level));
    const faces=shellFaces(boxes),planes=new Map();
    for(const f of faces){
      assert.ok(area(f)>0,`${seed}: zero-area face`);
      const p=[0,0,0];p[f.axis]=f.at+f.sign*1e-5;p[f.u]=(f.rect[0]+f.rect[1])/2;p[f.v]=(f.rect[2]+f.rect[3])/2;
      assert.ok(!boxes.some(b=>inside(p,b)),`${seed}: face inside a neighbouring wall`);
      p[f.axis]=f.at-f.sign*1e-5;
      assert.ok(boxes.some(b=>inside(p,b)),`${seed}: face does not bound a solid`);
      const key=`${f.axis}:${f.at.toFixed(6)}`,prev=planes.get(key)??[];
      for(const g of prev){
        const overlap=Math.min(f.rect[1],g.rect[1])-Math.max(f.rect[0],g.rect[0])>1e-6&&Math.min(f.rect[3],g.rect[3])-Math.max(f.rect[2],g.rect[2])>1e-6;
        assert.ok(!overlap,`${seed}: coplanar duplicate or opposing faces`);
      }
      prev.push(f);planes.set(key,prev);
    }
  }
});
