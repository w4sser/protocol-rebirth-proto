// Generated Archipelago trees (PRB-17 test, ?trees=test or ?trees=lineup; default gameplay is unchanged).
// Ten low-poly trees whose structure comes from ProcThreeTree (MIT, see third_party/ProcThreeTree-LICENSE):
// Scots pines, spruces, birch, a windswept island pine, a dead pine, a burnt spruce, juniper and hazel.
// The geometry is baked by tools/trees/gen-archipelago-trees.mjs (vertex colours in the painted-tree palette,
// flat shaded, no textures, no wind). Each variant is ONE InstancedMesh, so the whole island forest costs at most
// ten draw calls however many trees stand on it. Camera occlusion fades a tree with a dither pattern driven by a
// per-instance attribute (opaque, no sorting, no material clones).
import * as THREE from './vendor/three.module.js';
import {TREE_DATA} from './archipelago-generated-trees-data.mjs?v=2.50.0';

const TAU=Math.PI*2;
function hash(n){const x=Math.sin(n*127.1+311.7)*43758.5453;return x-Math.floor(x);}
const lin=c=>{const v=c/255;return v<=.04045?v/12.92:Math.pow((v+.055)/1.055,2.4);};

export function generatedTreesMode(search=typeof location!=='undefined'?location.search:''){
  const v=new URLSearchParams(search).get('trees');
  return v==='lineup'?'lineup':v==='test'?'test':null;
}

const b64=s=>{const bin=atob(s),u=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)u[i]=bin.charCodeAt(i);return u;};
let cache=null;
function variants(){
  if(cache)return cache;
  cache=new Map();
  for(const t of TREE_DATA){
    const pos=new Int16Array(b64(t.pos).buffer),col=b64(t.col),idx=new Uint16Array(b64(t.idx).buffer);
    const g=new THREE.BufferGeometry();
    g.setAttribute('position',new THREE.BufferAttribute(Float32Array.from(pos,v=>v/1000),3));
    g.setAttribute('color',new THREE.BufferAttribute(Float32Array.from(col,lin),3));
    g.setIndex(new THREE.BufferAttribute(idx,1));
    g.computeBoundingSphere();g.userData.shared=true;
    cache.set(t.id,{...t,geometry:g});
  }
  return cache;
}

let material=null;
function treeMaterial(){
  if(material)return material;
  material=new THREE.MeshStandardMaterial({vertexColors:true,flatShading:true,roughness:1});
  material.userData.shared=true;
  material.onBeforeCompile=shader=>{
    shader.vertexShader=shader.vertexShader
      .replace('#include <common>','#include <common>\nattribute float aFade;\nvarying float vFade;')
      .replace('#include <begin_vertex>','#include <begin_vertex>\nvFade=aFade;');
    shader.fragmentShader=shader.fragmentShader
      .replace('#include <common>','#include <common>\nvarying float vFade;')
      .replace('#include <clipping_planes_fragment>',[
        '#include <clipping_planes_fragment>',
        'if(vFade<.995){float dn=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));if(vFade<dn)discard;}'].join('\n'));
  };
  material.customProgramCacheKey=()=>'arch-generated-trees-v1';
  return material;
}

// Species choice per planned spot. planPaintedTrees already decides pine vs spruce in ~6 m stands; this adds the
// variety: birches among the pines, a windswept pine now and then, a dead pine or burnt spruce as rare accents.
export function pickVariant(spot){
  const seed=spot.treeSeed??Math.round(spot.x*111+spot.z*37),h=hash(seed+501),h2=hash(seed+77);
  if(spot.species==='bush')return h<.5?'juniper':'hazel';
  if(spot.species==='spruce')return h<.07?'burnt-spruce':h2<.5?'spruce-a':'spruce-b';
  if(h<.07)return 'dead-pine';
  if(h<.24)return 'wind-pine';
  if(h<.42)return 'birch';
  return h2<.5?'pine-a':'pine-b';
}

// Same positions as the painted forest (so before/after compare like for like), plus up to two bushes per island
// taken from spare prop spots.
export function planGeneratedTrees(level,planned,candidates=[]){
  const out=planned.map(s=>({...s,variant:pickVariant(s)}));
  for(const f of level.floors.filter(f=>!f.dir)){
    let n=0;
    for(const c of candidates){
      if(n>=2)break;
      if(Math.abs(c.x-f.x)>=f.w/2||Math.abs(c.z-f.z)>=f.d/2)continue;
      if(out.some(o=>Math.hypot(o.x-c.x,o.z-c.z)<1.8))continue;
      const seed=Math.round(c.x*131+c.z*71);
      if(hash(seed)>.6)continue;
      const spot={x:c.x,z:c.z,treeSeed:seed,species:'bush'};
      out.push({...spot,variant:pickVariant(spot)});n++;
    }
  }
  return out;
}

const FOOT=new THREE.BoxGeometry(1,1,1);FOOT.userData.shared=true;
const FOOT_MAT=new THREE.MeshBasicMaterial();FOOT_MAT.userData.shared=true;
function sizeFor(variant,seed){
  const bush=variant==='juniper'||variant==='hazel';
  return (bush?.8:.88)+hash(seed+9)*(bush?.4:.3);
}

export function createGeneratedTrees({low=false,lineup=false}={}){
  const V=variants();
  const trees=[]; // {handle,variant,x,z,rot,scale,spheres,index,opacity}
  function handle(spot){
    const d=V.get(spot.variant)??V.get('pine-a'),seed=spot.treeSeed??Math.round(spot.x*111+spot.z*37);
    const g=new THREE.Group();
    g.position.set(spot.x,0,spot.z);
    g.name='arch-gen-tree';g.userData.genTree=true;g.userData.visualOnly=true;g.userData.pineOpacity=1;
    const scale=sizeFor(spot.variant,seed);
    // invisible footprint so propInPassage() can judge it like any other prop (no draw call: visible=false)
    const foot=new THREE.Mesh(FOOT,FOOT_MAT);foot.visible=false;foot.scale.set(d.crownR*2*scale,d.height*scale,d.crownR*2*scale);foot.position.y=d.height*scale/2;g.add(foot);
    g.userData.tree={variant:spot.variant,seed,scale,rot:hash(seed+113)*TAU,x:spot.x,z:spot.z};
    return g;
  }
  let meshes=[],state=null;
  function commit(handles,parent){
    const by=new Map();
    for(const h of handles){const t=h.userData.tree;if(!by.has(t.variant))by.set(t.variant,[]);by.get(t.variant).push(h);}
    const M=new THREE.Matrix4(),Q=new THREE.Quaternion(),P=new THREE.Vector3(),S=new THREE.Vector3(),UP=new THREE.Vector3(0,1,0);
    trees.length=0;meshes=[];
    for(const [id,list] of by){
      const d=V.get(id),mesh=new THREE.InstancedMesh(d.geometry,treeMaterial(),list.length);
      const fade=new THREE.InstancedBufferAttribute(new Float32Array(list.length).fill(1),1);
      fade.setUsage(THREE.DynamicDrawUsage);mesh.geometry=d.geometry.clone();mesh.geometry.userData.shared=false;
      mesh.geometry.setAttribute('aFade',fade);
      list.forEach((h,i)=>{
        const t=h.userData.tree;
        M.compose(P.set(t.x,-.02,t.z),Q.setFromAxisAngle(UP,t.rot),S.setScalar(t.scale));mesh.setMatrixAt(i,M);
        const bush=id==='juniper'||id==='hazel',H=d.height*t.scale,R=d.crownR*t.scale;
        // occlusion spheres (a crown sphere and a lower body sphere); cheap analytic ray test, no raycast against triangles
        const spheres=bush?[[t.x,H*.45,t.z,Math.max(.35,R*.9)]]:[[t.x,H*.74,t.z,Math.max(.4,R*.85)],[t.x,H*.36,t.z,Math.max(.3,R*.5)]];
        trees.push({handle:h,id,x:t.x,z:t.z,spheres,fade,index:i,opacity:1});
        h.userData.genIndex=trees.length-1;
      });
      mesh.instanceMatrix.needsUpdate=true;mesh.computeBoundingSphere();
      mesh.castShadow=!low;mesh.receiveShadow=false;mesh.frustumCulled=true;mesh.name='arch-gen-trees-'+id;mesh.userData.visualOnly=true;
      parent.add(mesh);meshes.push(mesh);
    }
    state={meshes,trees};
    return state;
  }
  // Lineup for review: one of each variant in a row.
  function lineupSpots(origin){
    // The raid camera looks along (-1,*,-1), so screen-right is world (1,0,-1)/sqrt2: the row runs left to right on screen.
    const ids=[...V.keys()],gap=2.3,k=Math.SQRT1_2;
    return ids.map((variant,i)=>{const o=(i-(ids.length-1)/2)*gap;return {x:origin.x+o*k,z:origin.z-o*k,treeSeed:1000+i,species:'lineup',variant};});
  }
  // Does the ray (origin + t*dir, 0<t<far) pass through a tree's crown/body? Adds the handle to the set.
  function collect(ray,far,into){
    const o=ray.origin,d=ray.direction;
    for(const t of trees){
      for(const s of t.spheres){
        const dx=s[0]-o.x,dy=s[1]-o.y,dz=s[2]-o.z,u=dx*d.x+dy*d.y+dz*d.z;
        if(u<0||u>far)continue;
        if(dx*dx+dy*dy+dz*dz-u*u<=s[3]*s[3]){into.add(t.handle);break;}
      }
    }
  }
  // Same easing as the painted pines (fast to fade out, slower back in), floor .22.
  function fadeStep(occluded,dt){
    let dirty=false;
    for(const t of trees){
      const wanted=occluded.has(t.handle)?.22:1,cur=t.opacity;
      if(cur===wanted)continue;
      const k=1-Math.exp(-Math.min(Math.max(dt,0),.10)*(wanted<cur?13:7));
      let next=cur+(wanted-cur)*k;
      if(Math.abs(wanted-next)<.01)next=wanted;
      t.opacity=next;t.handle.userData.pineOpacity=next;
      t.fade.array[t.index]=next;t.fade.needsUpdate=true;dirty=true;
    }
    return dirty;
  }
  function stats(){
    let tris=0,count=0;const per={};
    for(const m of meshes){const n=m.count,t=(m.geometry.index.count/3)*n;tris+=t;count+=n;per[m.name.replace('arch-gen-trees-','')]=n;}
    return {drawCalls:meshes.length,instances:count,triangles:tris,perVariant:per,fading:trees.filter(t=>t.opacity<.995).length};
  }
  return {handle,commit,collect,fadeStep,lineupSpots,stats,variantIds:()=>[...V.keys()],get meshes(){return meshes;}};
}
