// PRB-14 INFILTRATE presentation: floor chevrons toward the next objective (plus, from PR2 on, the
// stealth readability layer). Render-only; reads round state, never mutates gameplay.
import {infilObjective,infilGuidePath,samplePath} from './infiltrate-level.js?v=2.28.93';

const GUIDE='#3FE0D0'; // cyan = system (AD palette)
const CHEVRONS=4;

export function createInfiltrateFx(THREE,scene){
  const group=new THREE.Group();group.name='infiltrate-fx';scene.add(group);
  // Flat chevron (pointing +z in local space), 0.9 m wide.
  const shape=new THREE.Shape();
  shape.moveTo(-.55,-.25);shape.lineTo(0,.3);shape.lineTo(.55,-.25);shape.lineTo(.55,.02);shape.lineTo(0,.57);shape.lineTo(-.55,.02);shape.closePath();
  const geo=new THREE.ShapeGeometry(shape);geo.rotateX(Math.PI/2);
  const chevrons=[];
  for(let i=0;i<CHEVRONS;i++){
    const m=new THREE.Mesh(geo,new THREE.MeshBasicMaterial({color:GUIDE,transparent:true,opacity:.6,side:THREE.DoubleSide,depthWrite:false,toneMapped:false}));
    m.renderOrder=4;m.visible=false;group.add(m);chevrons.push(m);
  }
  let cachedKey='',cachedPath=null;
  function update(round,position,clock){
    const on=!!round?.infiltrate&&!round.over;group.visible=on;
    if(!on)return null;
    const obj=infilObjective(round);
    const near=Math.hypot(obj.point.x-position.x,obj.point.z-position.z)<2.6;
    // Recompute the doorway path at most every ~0.25 m of travel.
    const key=`${obj.id}:${Math.round(position.x*4)}:${Math.round(position.z*4)}`;
    if(key!==cachedKey){cachedKey=key;cachedPath=infilGuidePath(position,obj.point);}
    const pts=near?[]:samplePath(cachedPath,1.3,1.4,CHEVRONS);
    const wave=(clock/650)%1;
    for(let i=0;i<CHEVRONS;i++){
      const m=chevrons[i],p=pts[i];m.visible=!!p;if(!p)continue;
      m.position.set(p.x,.05,p.z);m.rotation.y=p.angle;
      // A brightness wave runs away from the player so the direction reads even in a still frame.
      const phase=(i/CHEVRONS-wave+1)%1;
      m.material.opacity=(.4+.55*(1-phase))*(1-i*.1);
    }
    return obj;
  }
  function dispose(){scene.remove(group);geo.dispose();for(const m of chevrons)m.material.dispose();}
  return {group,update,dispose};
}
