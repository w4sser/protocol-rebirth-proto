// Reuse the approved, instanced local asset vocabulary with a progression in density.
import {planProfiledDressing} from './polyfork-profiles.mjs?v=2.28.115';
import {planCoastalLifeDressing} from './polyfork-coastal-life.mjs?v=2.28.115';
import {planMilitaryRemnantsDressing} from './polyfork-military-remnants.mjs?v=2.28.115';
import {propReservations} from './props-placement.mjs?v=2.28.115';
export function planArchipelagoDepthDressing(level,{quality='high',density=1}={}){
  const natural=planProfiledDressing(level,{quality:'high',density});
  const coastal=planCoastalLifeDressing(level,{quality:'high',density});
  const military=planMilitaryRemnantsDressing(level,{quality:'high',density});
  const islands=level.floors.filter(f=>!f.dir),res=propReservations(level),items=[],regions=natural.regions;
  for(const [index,f] of islands.entries()){
    const zone=f.depthArea??1,budget=[0,18,26,36][zone],local=[];
    const localNature=planProfiledDressing({...level,floors:[f,...level.floors.filter(p=>p.dir)]},{quality:'high',density:density*(zone===3?1.5:zone===1?.8:1)});
    const accents=(zone===2?coastal:military).items.filter(p=>p.region===index&&p.profile==='coastal-life');
    for(const item of [...accents,...localNature.items.map(p=>({...p,region:index}))]){
      if(res.blocked(item.x,item.z,1.3))continue;
      // A wide central combat clearing plus sparse perimeter clusters leaves >35% open.
      if(Math.abs(item.x-f.x)<f.w*.31&&Math.abs(item.z-f.z)<f.d*.31)continue;
      local.push(item);if(local.length>=budget)break;
    }
    items.push(...(quality==='low'?local.filter((_,i)=>i%2===0):local));
  }
  const architecture=military.architecture.filter(site=>islands[site.islandIndex]?.depthArea>=2)
    .filter((site,i,list)=>list.filter(s=>s.islandIndex===site.islandIndex).indexOf(site)<(islands[site.islandIndex].depthArea===3?2:1));
  return {regions,items,architecture,landmarks:[...coastal.landmarks,...architecture],militaryLandmarks:architecture};
}
