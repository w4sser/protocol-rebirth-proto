// Render-only wall join/clip pass (PRB-11): fixes two cosmetic bugs in the bunker wall shell
// without touching collision (level.walls stays exactly as generated).
//
// 1) Depth doorway mouths are punched/recut at LINK_WIDTH (3.2 m) so the player capsule never
//    snags on a jamb, but the visually intended clear opening is DEPTH_CLEAR_WIDTH (2.4 m) --
//    the outer 0.4 m on each side is where the corridor's own side wall lives. The room's flank
//    wall only reaches LINK_WIDTH/2, so that 0.4 m band at the jamb has no render geometry tying
//    it to the room's wall plane: a short stub. doorJambRenderFlanks() adds a render-only pair of
//    boxes per door that close exactly that band, at the room's wall thickness, for every door
//    (regular corridor, dead end, closet or inter-area link all push a plain {x,z} dir onto
//    room.doors, so one pass over level.rooms covers all of them).
// 2) Depth wall boxes frequently overlap in plan at L/T corners with mismatched heights (a 0.85 m
//    door flank crossing a 1.15 m closed wall, etc). wallSolids slices each box into bands from
//    THAT box's own height, so an overlap produces stepped caps/seams/z-fighting on the shared
//    corner column. clipMismatchedOverlaps() removes the shared area by always keeping the taller
//    box intact and trimming shorter ones to butt against its face. Equal-height overlaps are left
//    alone -- shellFaces already unions those into one clean surface.
import {RULES} from './levels.js?v=2.28.118';
import {DEPTH_CLEAR_WIDTH,LINK_WIDTH} from './depth-level.js?v=2.28.118';

const EPS=1e-3;

function subtractRect(r,c){
  const a=Math.max(r[0],c[0]),b=Math.min(r[1],c[1]),d=Math.max(r[2],c[2]),e=Math.min(r[3],c[3]);
  if(b-a<=EPS||e-d<=EPS)return [r];
  return [[r[0],a,r[2],r[3]],[b,r[1],r[2],r[3]],[a,b,r[2],d],[a,b,e,r[3]]].filter(q=>q[1]-q[0]>EPS&&q[3]-q[2]>EPS);
}
// Taller boxes are processed first and never clipped; a shorter box is trimmed against every
// different-height box already placed (iterative rectangle subtraction, same shape as
// structure-shell.js's own `subtract`). Same-height overlaps never clip each other.
export function clipMismatchedOverlaps(boxes){
  const order=boxes.map((_,i)=>i).sort((i,j)=>(boxes[j].h-boxes[i].h)||(i-j));
  const placed=[],out=[];
  for(const idx of order){
    const b=boxes[idx];
    let pieces=[[b.x-b.w/2,b.x+b.w/2,b.z-b.d/2,b.z+b.d/2]];
    for(const p of placed){
      if(!pieces.length)break;
      if(Math.abs(p.h-b.h)<EPS)continue;
      pieces=pieces.flatMap(r=>subtractRect(r,p.rect));
    }
    for(const r of pieces)out.push({...b,x:(r[0]+r[1])/2,z:(r[2]+r[3])/2,w:r[1]-r[0],d:r[3]-r[2]});
    placed.push({rect:[b.x-b.w/2,b.x+b.w/2,b.z-b.d/2,b.z+b.d/2],h:b.h});
  }
  return out;
}
function uniqueDoorDirs(room){
  const seen=new Set(),out=[];
  for(const d of room.doors??[]){
    if(!d||typeof d.x!=='number'||Math.abs(d.x)+Math.abs(d.z??0)>1.01||'w' in d||'id' in d)continue;
    const key=`${d.x},${d.z}`;if(seen.has(key))continue;seen.add(key);out.push(d);
  }
  return out;
}
const JAMB_H=.85; // every room flank / corridor-side wall at a Depth doorway is built at this height
export function doorJambRenderFlanks(level){
  if(!level.depth)return [];
  const t=RULES.wallThickness,lateral=(DEPTH_CLEAR_WIDTH+LINK_WIDTH)/4,width=(LINK_WIDTH-DEPTH_CLEAR_WIDTH)/2;
  const out=[];
  for(const room of level.rooms??[]){
    for(const dir of uniqueDoorDirs(room)){
      const isX=dir.x!==0;
      const edge={x:room.x+dir.x*(room.w/2-t/2),z:room.z+dir.z*(room.d/2-t/2)};
      for(const sign of [-1,1])out.push({
        x:isX?edge.x:edge.x+sign*lateral,
        z:isX?edge.z+sign*lateral:edge.z,
        w:isX?t:width,
        d:isX?width:t,
        h:JAMB_H,
      });
    }
  }
  return out;
}
export function renderWalls(level){
  const base=[...level.walls,...(level.wallDecor??[]),...doorJambRenderFlanks(level)];
  return clipMismatchedOverlaps(base);
}
